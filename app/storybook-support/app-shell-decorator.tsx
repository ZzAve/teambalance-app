import type { Decorator } from '@storybook/react-vite'
import { AppShellFrame } from '@shared/ui/AppShellFrame'
import { BottomNav } from '@shared/ui/BottomNav'
import { SideNav } from '@shared/ui/SideNav'
import { withRouter } from '@shared/testing/router-decorator'
import { AuthMeProvider, authenticatedUser } from '@shared/testing/auth-decorator'
import type { TeamRef } from '@shared/api/teams'
import { TeamSwitcherView } from '@features/switch-team/ui/TeamSwitcherView'
import { PageHeader } from '@widgets/page-header/ui/PageHeader'

// The one Team every page composite is rendered in. Its slug is what BottomNav builds the tab
// targets from, so the router must start on one of SHELL_ROUTES for the right tab to light up.
export const SHELL_TEAM: TeamRef = { id: 't1', name: 'Setpoint VT', slug: 'setpoint-vt' }

export const SHELL_ROUTES = {
  events: `/t/${SHELL_TEAM.slug}`,
  team: `/t/${SHELL_TEAM.slug}/team`,
  money: `/t/${SHELL_TEAM.slug}/money`,
  account: '/account',
  season: `/t/${SHELL_TEAM.slug}/season`,
} as const

/**
 * Needs a router below it for BottomNav's links and active-tab derivation, so use it as
 * `decorators: [withAppShell, withRouter]` and point `parameters.router.initialEntries` at the
 * matching SHELL_ROUTES entry — `appShell(tab)` bundles both, plus the `fullscreen` layout so the
 * frame sits flush against the viewport like the real one, with no preview padding around it.
 * This lives outside `src/` on purpose: it reaches across FSD layers (shared + features) in a way
 * no production module may. It also stays out of `.storybook/`: Chromatic treats every file there as
 * global, so an edit would re-snapshot the whole catalogue instead of the stories that import this.
 */
export const withAppShell: Decorator = (Story, { parameters }) => (
  // `contain-layout` makes this box the containing block for BottomNav's `position: fixed`. In the
  // product the bar pins to the viewport, which is what you want on a page you scroll; a snapshot
  // has no scrolling, and Chromatic renders the page at its full content height while `fixed` still
  // resolves against the capture viewport. A composite taller than one viewport therefore draws the
  // bar one viewport down — across the middle of the picture, over whatever card is there. Pinning
  // it to the frame instead puts it under the content, where a reader expects it.
  <div className="contain-layout">
    <AuthMeProvider user={authenticatedUser(SHELL_TEAM)}>
      <AppShellFrame
        teamSwitcher={<TeamSwitcherView teams={[SHELL_TEAM]} activeTeam={SHELL_TEAM} onSelect={() => {}} />}
        nav={<BottomNav />}
        sideNav={<SideNav />}
        wide={parameters.shellWide}
      >
        {parameters.shellPageTitle && <PageHeader title={parameters.shellPageTitle} backTo={parameters.shellPageBackTo} />}
        <Story />
      </AppShellFrame>
    </AuthMeProvider>
  </div>
)

export function appShell(tab: keyof typeof SHELL_ROUTES, pageTitle?: string, backTo?: string) {
  return {
    decorators: [withAppShell, withRouter] as Decorator[],
    parameters: { layout: 'fullscreen', router: { initialEntries: [SHELL_ROUTES[tab]] }, shellPageTitle: pageTitle, shellPageBackTo: backTo },
  }
}
