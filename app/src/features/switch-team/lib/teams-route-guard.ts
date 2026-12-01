import type { AuthenticatedUser } from '@shared/api/auth'
import { LOGIN_PATH } from '@shared/api/auth-redirect'

type GuardUser = Pick<AuthenticatedUser, 'teams'> | null

/**
 * Slice 2 relaxes this (ADR-0027 §4): an Active Team no longer bounces to `/` — the Teams view is now
 * the fuller entry point (switch · join · create) and must be reachable *with* a team set.
 */
export function teamsRouteRedirect(user: GuardUser): typeof LOGIN_PATH | '/onboarding' | null {
  if (!user) return LOGIN_PATH
  if (user.teams.length === 0) return '/onboarding'
  return null
}
