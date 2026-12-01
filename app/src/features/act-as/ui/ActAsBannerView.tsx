import { Trans, useTranslation } from 'react-i18next'
import { Button } from '@shared/ui/button'

interface ActAsBannerViewProps {
  /** The Team the Platform Admin is currently inside; null renders nothing at all. */
  teamName?: string | null
  isExiting?: boolean
  onExit: () => void
}

export function ActAsBannerView({ teamName, isExiting, onExit }: ActAsBannerViewProps) {
  const { t } = useTranslation()
  if (!teamName) return null

  return (
    <div
      role="status"
      aria-label={t('actAs.banner')}
      className="flex flex-wrap items-center justify-between gap-3 border-b border-gold/40 bg-gold/15 px-5 py-2"
    >
      <p className="text-small">
        <Trans i18nKey="actAs.inside" values={{ team: teamName }} components={{ team: <span className="font-semibold" /> }} />
      </p>
      <Button size="sm" variant="outline" disabled={isExiting} onClick={onExit}>
        {t('actAs.exit')}
      </Button>
    </div>
  )
}
