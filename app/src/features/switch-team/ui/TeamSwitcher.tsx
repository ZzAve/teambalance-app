import { useNavigate } from '@tanstack/react-router'
import { useAuthMe } from '@shared/api/auth'
import { teamRoutes } from '@shared/lib/team-routes'
import { TeamSwitcherView } from './TeamSwitcherView'

export function TeamSwitcher() {
  const navigate = useNavigate()
  const { data: user } = useAuthMe()

  return (
    <TeamSwitcherView
      teams={user?.teams ?? []}
      activeTeam={user?.activeTeam ?? null}
      onSelect={(slug) => navigate({ to: teamRoutes(slug).events })}
    />
  )
}
