import { useEffect, useRef, useState } from 'react'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { useVerifyMagicLink } from '@shared/api/auth'
import { clearSession, hasClearableSession } from '@shared/api/clear-session'
import { browserPreferenceStorage } from '@shared/preferences/preferences'
import { writeLastSignInMethod } from '@shared/api/last-sign-in-method'
import { VerifyErrorView } from '@shared/ui/VerifyErrorView'
import { useTranslation } from 'react-i18next'

export const Route = createFileRoute('/auth/verify')({
  component: VerifyPage,
  validateSearch: (search: Record<string, unknown>): { token?: string } => ({
    token: typeof search.token === 'string' ? search.token : undefined,
  }),
})

function VerifyPage() {
  const { token } = Route.useSearch()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const verifyMagicLink = useVerifyMagicLink()
  const { t } = useTranslation()
  const [error, setError] = useState<string | null>(null)
  const attempted = useRef(false)

  useEffect(() => {
    if (attempted.current || !token) return
    attempted.current = true

    verifyMagicLink
      .mutateAsync(token)
      .then((session) => {
        queryClient.setQueryData(['auth', 'me'], session.user)
        writeLastSignInMethod(browserPreferenceStorage(), 'email')
        void queryClient.invalidateQueries({ queryKey: ['auth', 'me'], refetchType: 'all' })

        if (session.inviteOutcome === 'UNAVAILABLE') {
          navigate({ to: '/onboarding', search: { invite: 'unavailable' }, replace: true })
          return
        }

        navigate({ to: '/', replace: true })
      })
      .catch(() => setError(t('auth.verify.expired')))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token])

  if (!token || error) {
    return (
      <VerifyErrorView
        message={error ?? t('auth.verify.missingToken')}
        onLogout={hasClearableSession() ? () => clearSession() : undefined}
      />
    )
  }

  return (
    <div className="mx-auto mt-16 max-w-sm text-center">
      <p className="text-small text-muted-foreground">{t('auth.verify.signingIn')}</p>
    </div>
  )
}
