import { useRouterState } from '@tanstack/react-router'
import { useLogout } from '@shared/api/auth'
import { clearSession } from '@shared/api/clear-session'
import { DemoBannerView } from './DemoBannerView'

const START_TEAM_HREF = 'mailto:teams@teambalance.nl?subject=Request%20a%20team%20on%20TeamBalance'

export function DemoBanner() {
  const onPicker = useRouterState({ select: (s) => s.location.pathname === '/demo' })
  const logout = useLogout()

  return (
    <DemoBannerView
      startTeamHref={START_TEAM_HREF}
      onSwitchRole={onPicker ? undefined : () => logout.mutate(undefined, { onSuccess: clearSession })}
      isSwitching={logout.isPending}
    />
  )
}
