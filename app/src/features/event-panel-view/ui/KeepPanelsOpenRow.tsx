import { Switch } from '@shared/ui/switch'
import { useTranslation } from 'react-i18next'

interface KeepPanelsOpenRowProps {
  defaultExpanded: boolean
  onDefaultExpandedChange: (defaultExpanded: boolean) => void
}

/**
 * It is one page-wide setting, so it sits in the page header's control rather than inside each
 * panel: a control drawn once per open card reads as a per-card one, and charges every open panel a
 * row for a setting a member touches once.
 */
export function KeepPanelsOpenRow({ defaultExpanded, onDefaultExpandedChange }: KeepPanelsOpenRowProps) {
  const { t } = useTranslation()
  return (
    <div className="flex items-center justify-between gap-2.5">
      <div>
        <div className="text-small font-semibold">{t('filters.keepOpen')}</div>
        <div className="mt-0.5 text-caption text-muted-foreground">
          {defaultExpanded ? t('filters.keepOpenOn') : t('filters.keepOpenOff')}
        </div>
      </div>
      <Switch checked={defaultExpanded} onCheckedChange={onDefaultExpandedChange} aria-label={t('filters.keepOpen')} />
    </div>
  )
}
