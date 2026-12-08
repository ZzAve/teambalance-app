import { createFileRoute, redirect, useNavigate } from '@tanstack/react-router'
import { useAuthMe } from '@shared/api/auth'
import { currentMemberQueryOptions, useCurrentMember, useCompleteOnboarding, MemberUpdateError } from '@shared/api/members'
import { useCopyPersonalPhotoToTeam } from '@shared/api/photos'
import { usePositions } from '@shared/api/positions'
import { queryClient } from '@shared/api/query-client'
import { useTeamRoutes, teamRoutes } from '@shared/lib/team-routes'
import { GetStartedView } from '@pages/get-started/ui/GetStartedView'

export const Route = createFileRoute('/t/$slug/get-started/')({
  beforeLoad: async ({ params }) => {
    let member = null
    try {
      member = await queryClient.ensureQueryData(currentMemberQueryOptions)
    } catch {
      // Session/member unconfirmed — let the root guard handle it; don't block this screen.
    }
    if (member?.onboarded) throw redirect({ to: teamRoutes(params.slug).events })
  },
  component: GetStartedPage,
})

/** A failed copy does not hold them up: the photo can still be set from their page. */
function GetStartedPage() {
  const navigate = useNavigate()
  const routes = useTeamRoutes()
  const { data: user } = useAuthMe()
  const { data: member, isLoading, error, refetch } = useCurrentMember()
  const { data: positions } = usePositions()
  const completeOnboarding = useCompleteOnboarding()
  const copyPersonalPhoto = useCopyPersonalPhotoToTeam()

  const errorCode = completeOnboarding.error instanceof MemberUpdateError ? completeOnboarding.error.code : undefined

  return (
    <GetStartedView
      member={member}
      positions={positions ?? []}
      isLoading={isLoading}
      isError={!!error}
      isSaving={completeOnboarding.isPending || copyPersonalPhoto.isPending}
      errorCode={errorCode}
      hasPersonalPhoto={!!user?.personalPhotoVersion}
      onRetry={() => void refetch()}
      onSubmit={(displayName, positionId, shirtNumber, usePersonalPhoto) => {
        if (!member) return
        completeOnboarding.mutate(
          { displayName, role: member.role, positionId, shirtNumber },
          {
            onSuccess: async () => {
              if (usePersonalPhoto) await copyPersonalPhoto.mutateAsync().catch(() => undefined)
              navigate({ to: routes.events })
            },
          },
        )
      }}
    />
  )
}
