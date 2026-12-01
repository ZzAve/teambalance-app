import { Button } from '@shared/ui/button'
import { useTranslation } from 'react-i18next'
import { QueryErrorState } from './QueryErrorState'

interface RouteErrorFallbackProps {
  /** Recover — typically a full reload to re-fetch the shell and its current chunk hashes. */
  onRetry: () => void
  /**
   * Local escape hatch (ADR-0027 §3): a client-only `clearSession()`. Present only when a session
   * exists — or might; omitted once the auth probe has resolved to "no user", when there is nothing
   * to log out of. Rendered beside Retry.
   */
  onLogout?: () => void
}

export function RouteErrorFallback({ onRetry, onLogout }: RouteErrorFallbackProps) {
  const { t } = useTranslation()
  return (
    <QueryErrorState
      title={t('shell.routeError.title')}
      description={t('shell.routeError.description')}
      onRetry={onRetry}
    >
      {onLogout && (
        <Button variant="ghost" onClick={onLogout}>
          {t('account.logout')}
        </Button>
      )}
    </QueryErrorState>
  )
}
