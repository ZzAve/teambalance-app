import type { ReactNode } from 'react'
import { Trans, useTranslation } from 'react-i18next'

interface OnboardingHubViewProps {
  onChooseJoin: () => void
  requestTeam: ReactNode
  inviteUnavailable?: boolean
}

/**
 * Deliberately not personalized (displayName is an email-derived placeholder for new users).
 */
export function OnboardingHubView({ onChooseJoin, requestTeam, inviteUnavailable }: OnboardingHubViewProps) {
  const { t } = useTranslation()
  return (
    <div className="mx-auto mt-10 max-w-sm text-center">
      <h1 className="font-display text-title font-bold">{t('onboarding.welcome')}</h1>
      {inviteUnavailable && (
        <p className="mt-3 rounded-lg border border-gold/40 bg-gold/10 p-3 text-small text-foreground">
          <Trans i18nKey="onboarding.inviteUnavailable" components={{ b: <span className="font-medium" /> }} />
        </p>
      )}
      <p className="mt-2 text-small text-muted-foreground">
        {inviteUnavailable
          ? t('onboarding.howToStart')
          : t('onboarding.signedInNoTeam')}
      </p>

      <div className="mt-8 flex flex-col gap-4">
        <button
          type="button"
          onClick={onChooseJoin}
          className="rounded-lg border border-border bg-blue/5 p-4 text-left transition-colors hover:border-blue focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          <span className="block text-lead font-semibold">{t('onboarding.haveInvite')}</span>
          <span className="mt-1 block text-small text-muted-foreground">{t('onboarding.sharedLink')}</span>
        </button>

        {requestTeam}
      </div>
    </div>
  )
}
