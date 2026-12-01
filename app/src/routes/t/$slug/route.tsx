import { createFileRoute, redirect, Outlet } from '@tanstack/react-router'
import { authMeQueryOptions } from '@shared/api/auth'
import { LOGIN_PATH } from '@shared/api/auth-redirect'
import { currentMemberQueryOptions } from '@shared/api/members'
import { moneyPoolQueryOptions } from '@shared/api/money-pool'
import { queryClient } from '@shared/api/query-client'
import { activateTeam } from '@shared/api/teams'
import { teamRoutes } from '@shared/lib/team-routes'

export const Route = createFileRoute('/t/$slug')({
  beforeLoad: async ({ params, location }) => {
    let user = await queryClient.ensureQueryData(authMeQueryOptions).catch(() => null)
    if (!user) throw redirect({ to: LOGIN_PATH })

    if (user.activeTeam?.slug !== params.slug) {
      const activated = await activateTeam(params.slug).catch(() => null)
      if (!activated) throw redirect({ to: '/' })
      user = await queryClient.ensureQueryData(authMeQueryOptions).catch(() => null)
      if (!user) throw redirect({ to: LOGIN_PATH })
    }

    if (user.moneyPoolEnabled !== false) void queryClient.ensureQueryData(moneyPoolQueryOptions).catch(() => undefined)

    if (user.actAs) return

    const routes = teamRoutes(params.slug)
    if (location.pathname.replace(/\/$/, '') === routes.getStarted) return
    const member = await queryClient.ensureQueryData(currentMemberQueryOptions).catch(() => null)
    if (member && !member.onboarded) throw redirect({ to: routes.getStarted })
  },
  component: () => <Outlet />,
})
