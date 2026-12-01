import { useMoneyPoolSettings, useSetMoneyPoolSettings } from '@shared/api/money-pool'
import { useTranslation } from 'react-i18next'
import { MoneySettingsView } from './MoneySettingsView'

export function MoneySettings() {
  const { data: settings, isLoading, error } = useMoneyPoolSettings()
  const save = useSetMoneyPoolSettings()
  const { t } = useTranslation()

  return (
    <MoneySettingsView
      settings={settings}
      isLoading={isLoading}
      isError={!!error}
      isSaving={save.isPending}
      saved={save.isSuccess}
      error={save.error ? t('moneySettings.saveFailed') : null}
      onSave={(next) => save.mutate(next)}
    />
  )
}
