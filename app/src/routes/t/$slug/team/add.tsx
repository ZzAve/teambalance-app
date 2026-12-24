import { createFileRoute, redirect, useNavigate } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { authMeQueryOptions } from '@shared/api/auth'
import { MemberUpdateError, useAddMember } from '@shared/api/members'
import { usePositions } from '@shared/api/positions'
import { queryClient } from '@shared/api/query-client'
import { teamRoutes } from '@shared/lib/team-routes'
import { AddMemberView } from '@pages/add-member/ui/AddMemberView'

export const Route = createFileRoute('/t/$slug/team/add')({
  beforeLoad: async ({ params }) => {
    let user = null
    try {
      user = await queryClient.ensureQueryData(authMeQueryOptions)
    } catch {
      // Session unconfirmed: treat as not authorized.
    }
    if (user?.role !== 'ADMIN') throw redirect({ to: teamRoutes(params.slug).team })
  },
  component: AddMemberPage,
})

function AddMemberPage() {
  const { slug } = Route.useParams()
  const navigate = useNavigate()
  const { data: positions, isLoading, error, refetch } = usePositions()
  const addMember = useAddMember()
  const { t } = useTranslation()
  const errorCode = addMember.error instanceof MemberUpdateError ? addMember.error.code : undefined
  const errorMessage =
    addMember.isError && errorCode !== 'NAME_TAKEN' && errorCode !== 'NUMBER_TAKEN'
      ? errorCode
        ? addMember.error.message
        : t('errors.saveFailed')
      : undefined
  const toTeam = () => void navigate({ to: teamRoutes(slug).team })

  return (
    <AddMemberView
      positions={positions ?? []}
      isLoading={isLoading}
      isError={!!error}
      onRetry={() => void refetch()}
      isSaving={addMember.isPending}
      errorCode={errorCode}
      errorMessage={errorMessage}
      onCancel={toTeam}
      onSubmit={(displayName, positionId, shirtNumber) =>
        addMember.mutate(
          { displayName, positionId, shirtNumber },
          {
            onSuccess: (member) => {
              toTeam()
              toast.success(t('addMember.added', { name: displayName }), {
                // Opens the new Member's page, where the claim-link card is.
                actionButtonStyle: { minHeight: '2.75rem' },
                action: {
                  label: t('addMember.openMember'),
                  onClick: () => void navigate({ to: teamRoutes(slug).member(member.userId) }),
                },
              })
            },
          },
        )
      }
    />
  )
}
