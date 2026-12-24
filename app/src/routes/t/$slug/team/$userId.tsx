import { useState } from 'react'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { toast } from 'sonner'
import { useCurrentUser } from '@shared/api/auth'
import { MemberUpdateError, useMembers, useRemoveMember, useUnlinkMember, useUpdateMember, type Role } from '@shared/api/members'
import { teamRoutes } from '@shared/lib/team-routes'
import { toggleRole } from '@features/manage-members/lib/roster'
import { PhotoError, personalPhotoUrl, useCopyPersonalPhotoToTeam, useRemoveTeamPhoto, useUploadTeamPhoto } from '@shared/api/photos'
import { usePositions } from '@shared/api/positions'
import { PaymentAliases } from '@features/edit-payment-aliases/ui/PaymentAliases'
import { ClaimLinkCard } from '@features/share-claim-link/ui/ClaimLinkCard'
import { MemberDetailView } from '@pages/member/ui/MemberDetailView'
import { useTranslation } from 'react-i18next'

export const Route = createFileRoute('/t/$slug/team/$userId')({
  component: MemberDetailPage,
})

function MemberDetailPage() {
  const { slug, userId } = Route.useParams()
  const navigate = useNavigate()
  const currentUser = useCurrentUser()
  const { data: members, isLoading, error, refetch } = useMembers()
  const { data: positions } = usePositions()
  const updateMember = useUpdateMember()
  // A second instance, so an Admin-group refusal (LAST_ADMIN) does not show up in the profile form.
  const adminUpdate = useUpdateMember()
  const removeMember = useRemoveMember()
  const unlinkMember = useUnlinkMember()
  const uploadPhoto = useUploadTeamPhoto()
  const copyPersonalPhoto = useCopyPersonalPhotoToTeam()
  const removePhoto = useRemoveTeamPhoto()
  const [isEditing, setIsEditing] = useState(false)
  const { t } = useTranslation()

  const member = members?.find((m) => m.userId === userId)
  const isLastAdmin = member?.role === 'ADMIN' && members?.filter((m) => m.role === 'ADMIN').length === 1
  const errorCode = updateMember.error instanceof MemberUpdateError ? updateMember.error.code : undefined
  const errorMessage =
    updateMember.isError && errorCode !== 'NAME_TAKEN' && errorCode !== 'NUMBER_TAKEN'
      ? (updateMember.error instanceof MemberUpdateError ? updateMember.error.message : t('errors.saveFailed'))
      : undefined
  const photoMutations = [uploadPhoto, copyPersonalPhoto, removePhoto]
  const photoError = photoMutations.find((m) => m.isError)?.error
  const resetPhotoErrors = () => photoMutations.forEach((m) => m.reset())
  const isSelf = !!currentUser?.memberId && currentUser.memberId === userId
  const adminError = adminUpdate.error ?? removeMember.error ?? unlinkMember.error
  const adminErrorMessage = adminError
    ? adminError instanceof MemberUpdateError
      ? adminError.message
      : t('errors.saveFailed')
    : undefined
  // The update saves the whole member, so each Admin-group change resends the rest as it is.
  const adminSave = (change: { role?: Role; positionId?: string | null }) => {
    if (!member) return
    removeMember.reset()
    unlinkMember.reset()
    adminUpdate.mutate({
      userId,
      displayName: member.displayName,
      role: change.role ?? member.role,
      positionId: change.positionId !== undefined ? change.positionId : (member.position?.id ?? null),
      shirtNumber: member.shirtNumber ?? null,
    })
  }

  return (
    <MemberDetailView
      member={member}
      positions={positions ?? []}
      isLoading={isLoading}
      isError={!!error}
      onRetry={() => void refetch()}
      canEdit={isSelf || currentUser?.role === 'ADMIN'}
      isEditing={isEditing}
      isSaving={updateMember.isPending}
      errorCode={errorCode}
      errorMessage={errorMessage}
      onEdit={() => {
        updateMember.reset()
        setIsEditing(true)
      }}
      onCancelEdit={() => setIsEditing(false)}
      onSubmit={(displayName, positionId, shirtNumber) => {
        if (!member) return
        updateMember.mutate(
          { userId, displayName, role: member.role, positionId, shirtNumber },
          {
            // The form closes on success, so the confirmation is a toast (as for expense edits).
            onSuccess: () => {
              setIsEditing(false)
              toast.success(t('profileForm.saved'))
            },
          },
        )
      }}
      canChangePhoto={isSelf}
      canRemovePhoto={isSelf || currentUser?.role === 'ADMIN'}
      personalPhotoUrl={currentUser?.personalPhotoVersion ? personalPhotoUrl(currentUser.personalPhotoVersion) : undefined}
      isPhotoSaving={photoMutations.some((m) => m.isPending)}
      photoErrorMessage={
        photoError ? (photoError instanceof PhotoError ? photoError.message : t('photo.error.FAILED')) : undefined
      }
      onUploadPhoto={(photo) => {
        resetPhotoErrors()
        uploadPhoto.mutate(photo)
      }}
      onUsePersonalPhoto={() => {
        resetPhotoErrors()
        copyPersonalPhoto.mutate()
      }}
      onRemovePhoto={() => {
        resetPhotoErrors()
        removePhoto.mutate(userId)
      }}
      claimLink={
        // Only an explicit false: an API from before the field sends nothing.
        currentUser?.role === 'ADMIN' && member?.hasAccount === false ? (
          <ClaimLinkCard key={userId} memberId={userId} name={member.displayName} />
        ) : undefined
      }
      paymentAliases={currentUser?.moneyPoolEnabled !== false ? <PaymentAliases userId={userId} /> : undefined}
      canAdminister={!isSelf && currentUser?.role === 'ADMIN'}
      isAdminSaving={adminUpdate.isPending || removeMember.isPending || unlinkMember.isPending}
      adminErrorMessage={adminErrorMessage}
      onChangePosition={(positionId) => adminSave({ positionId })}
      onToggleRole={() => member && adminSave({ role: toggleRole(member.role) })}
      onRemove={() => {
        adminUpdate.reset()
        unlinkMember.reset()
        removeMember.mutate({ userId }, { onSuccess: () => navigate({ to: teamRoutes(slug).team }) })
      }}
      canUnlink
      unlinkBlockedReason={isLastAdmin ? t('errors.member.lastAdmin') : undefined}
      teamName={currentUser?.activeTeam?.name}
      onUnlink={() => {
        if (!member) return
        adminUpdate.reset()
        removeMember.reset()
        unlinkMember.mutate(
          { userId },
          { onSuccess: () => toast.success(t('memberDetail.unlinked', { name: member.displayName })) },
        )
      }}
    />
  )
}
