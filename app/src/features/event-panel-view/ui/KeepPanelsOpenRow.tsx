import { Switch } from '@shared/ui/switch'
import { useTranslation } from 'react-i18next'

interface KeepPanelsOpenRowProps {
  defaultExpanded: boolean
  onDefaultExpandedChange: (defaultExpanded: boolean) => void
}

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
