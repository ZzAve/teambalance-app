import type { AuthenticatedUser } from '@shared/api/auth'

/** What renders is a pure function of the authenticated user (ADR-0027 §2), never of the URL. */
export type AccountSection = 'signIn' | 'teamProfile' | 'teams' | 'preferences' | 'platformAdmin' | 'logout'

const ORDER: AccountSection[] = ['signIn', 'teamProfile', 'teams', 'preferences', 'platformAdmin', 'logout']

type AccountUser = Pick<AuthenticatedUser, 'activeTeam' | 'isPlatformAdmin' | 'actAs'>

/**
 * Which Account rows are visible for this session.
 *
 * - **Sign-in / Teams / Preferences / Log out** — always. Log out is the whole point: it must be
 *   reachable from every signed-in state.
 * - **Team profile** — an Active Team and not acting-as. It links to the viewer's own member page,
 *   the one editor of their name, position, shirt number, Team Photo and payment aliases. A Platform
 *   Admin acting-as is a Virtual Member that is never written (ADR-0024 §2), so has no such page.
 * - **Platform admin** — only for a Platform Admin.
 */
export function accountSections(user: AccountUser): AccountSection[] {
  const present = new Set<AccountSection>(['signIn', 'teams', 'preferences', 'logout'])
  if (user.activeTeam && !user.actAs) present.add('teamProfile')
  if (user.isPlatformAdmin) present.add('platformAdmin')
  return ORDER.filter((section) => present.has(section))
}

/** The id the Account pages key the caller by (member page link, avatar colour): the Member id, else the Account id when there is no Member. */
export function personKey(user: Pick<AuthenticatedUser, 'id' | 'memberId'>): string {
  return user.memberId ?? user.id
}
