import { createRootRoute, redirect, Outlet, useRouterState } from '@tanstack/react-router'
import { useEffect, useRef } from 'react'
import { Toaster } from 'sonner'
import { Providers } from '@app/providers'
import { SwUpdateManager } from '@app/pwa/sw-update'
import { AppShellFrame } from '@shared/ui/AppShellFrame'
import { BottomNav } from '@shared/ui/BottomNav'
import { SideNav } from '@shared/ui/SideNav'
import { CommandPalette } from '@features/command-palette/ui/CommandPalette'
import { authMeQueryOptions } from '@shared/api/auth'
import { TeamSwitcher } from '@features/switch-team/ui/TeamSwitcher'
import { ActAsBanner } from '@features/act-as/ui/ActAsBanner'
import { PasskeyPrompt } from '@features/passkey-prompt/ui/PasskeyPrompt'
import { DemoBanner } from '@widgets/demo-banner/ui/DemoBanner'
import { PinnedPostsStrip } from '@widgets/pinned-posts-strip/ui/PinnedPostsStrip'
import { LOGIN_PATH } from '@shared/api/auth-redirect'
import { IS_DEMO_BUILD } from '@shared/lib/demo-build'
import { queryClient } from '@shared/api/query-client'
import { directionFromIndices } from '@shared/lib/view-transition-direction'
import { useThemeSync } from '@shared/theme/theme-store'
import { useTranslation } from 'react-i18next'

function isAuthRoute(pathname: string): boolean {
  return pathname === '/login' || pathname === '/demo' || pathname.startsWith('/auth/') || /^\/invite\/[^/]+$/.test(pathname)
}

function isAccountRoute(pathname: string): boolean {
  return pathname === '/account' || pathname.startsWith('/account/')
}

function isTeamlessRoute(pathname: string): boolean {
  const path = pathname.replace(/\/$/, '')
  return (
    path === '/onboarding' ||
    path === '/onboarding/join' ||
    path === '/create-team' ||
    path === '/select-team' ||
    path === '/admin/creation-codes' ||
    path === '/admin/teams' ||
    isAccountRoute(path)
  )
}

export const Route = createRootRoute({
  component: RootLayout,
  beforeLoad: async ({ location }) => {
    if (isAuthRoute(location.pathname)) return
    const user = await queryClient.ensureQueryData(authMeQueryOptions)
    if (!user) throw redirect({ to: LOGIN_PATH })

    if (isTeamlessRoute(location.pathname)) return
    if (user.teams.length > 0) return
    if (user.actAs) return
    throw redirect({ to: user.isPlatformAdmin ? '/admin/teams' : '/onboarding' })
  },
})

function useViewTransitions() {
  const href = useRouterState({ select: (s) => s.location.href })
  const historyIndex = useRouterState({ select: (s) => s.location.state.__TSR_index })
  const prevIndexRef = useRef<number | undefined>(undefined)

  useEffect(() => {
    const direction = directionFromIndices(prevIndexRef.current, historyIndex)
    document.documentElement.classList.toggle('vt-slide-back', direction === 'back')
    prevIndexRef.current = historyIndex
  }, [href, historyIndex])
}

function RootLayout() {
  useViewTransitions()
  const theme = useThemeSync()
  const { t } = useTranslation()
  const pathname = useRouterState({ select: (s) => s.location.pathname })

  return (
    <Providers>
      <AppShellFrame
        teamSwitcher={<TeamSwitcher />}
        banner={
          <>
            {IS_DEMO_BUILD && <DemoBanner />}
            <ActAsBanner />
            {!isAuthRoute(pathname) && <PinnedPostsStrip />}
          </>
        }
        nav={isAuthRoute(pathname) ? undefined : <BottomNav />}
        sideNav={
          isAuthRoute(pathname) ? undefined : (
            <>
              <CommandPalette />
              <SideNav />
            </>
          )
        }
        wide={/^\/t\/[^/]+\/season\/?$/.test(pathname)}
      >
        <Outlet />
      </AppShellFrame>
      <Toaster position="top-center" richColors theme={theme} containerAriaLabel={t('toasts.label')} />
      <SwUpdateManager />
      {!isAuthRoute(pathname) && !isAccountRoute(pathname) && <PasskeyPrompt />}
    </Providers>
  )
}
