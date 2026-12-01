import type { AuthenticatedUser } from '@shared/api/auth'
import { LOGIN_PATH } from '@shared/api/auth-redirect'

type GuardUser = Pick<AuthenticatedUser, 'teams'> | null

export function teamsRouteRedirect(user: GuardUser): typeof LOGIN_PATH | '/onboarding' | null {
  if (!user) return LOGIN_PATH
  if (user.teams.length === 0) return '/onboarding'
  return null
}
