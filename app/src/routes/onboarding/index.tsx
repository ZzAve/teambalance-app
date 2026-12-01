import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { RequestTeam } from '@features/request-team/ui/RequestTeam'
import { OnboardingHubView } from '@features/onboarding-hub/ui/OnboardingHubView'

export const Route = createFileRoute('/onboarding/')({
  component: OnboardingPage,
  validateSearch: (search: Record<string, unknown>): { invite?: 'unavailable' } => ({
    invite: search.invite === 'unavailable' ? 'unavailable' : undefined,
  }),
})

function OnboardingPage() {
  const navigate = useNavigate()
  const { invite } = Route.useSearch()

  return (
    <OnboardingHubView
      onChooseJoin={() => navigate({ to: '/onboarding/join' })}
      requestTeam={<RequestTeam onOpenCreateTeam={(search) => navigate({ to: '/create-team', search })} />}
      inviteUnavailable={invite === 'unavailable'}
    />
  )
}
