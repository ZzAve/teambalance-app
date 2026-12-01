import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createRouter, RouterProvider } from '@tanstack/react-router'
import { routeTree } from '../routeTree.gen'
import { WakingSplash } from '@shared/ui/ColdStartSplash'
import { RouteErrorFallback } from '@shared/ui/RouteErrorFallback'
import { NotFoundView } from '@shared/ui/NotFoundView'
import { clearSession, hasClearableSession } from '@shared/api/clear-session'
import { RootErrorBoundary } from '@app/RootErrorBoundary'
import { installChunkErrorHandler, markAppLoaded } from '@shared/lib/chunk-reload'
import { registerAppServiceWorker } from '@app/pwa/sw-registration'
import { startLanguage } from '@shared/i18n/language'
import { reportError, startErrorReporting } from '@shared/lib/error-reporting'
import { startAnalytics } from '@shared/lib/analytics'
import './styles/global.css'

startErrorReporting()

installChunkErrorHandler()

registerAppServiceWorker()

startLanguage()

const router = createRouter({
  routeTree,
  defaultViewTransition: true,
  defaultPreload: 'intent',
  defaultPendingComponent: WakingSplash,
  defaultErrorComponent: () => (
    <RouteErrorFallback
      onRetry={() => window.location.reload()}
      onLogout={hasClearableSession() ? () => clearSession() : undefined}
    />
  ),
  defaultNotFoundComponent: () => (
    <NotFoundView onLogout={hasClearableSession() ? () => clearSession() : undefined} />
  ),
})

router.subscribe('onResolved', markAppLoaded)

startAnalytics(router)

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RootErrorBoundary onError={reportError}>
      <RouterProvider router={router} />
    </RootErrorBoundary>
  </StrictMode>,
)
