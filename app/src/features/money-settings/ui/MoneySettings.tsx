import { useMoneyPoolSettings, useSetMoneyPoolSettings } from '@shared/api/money-pool'
import { useTranslation } from 'react-i18next'
import { MoneySettingsView } from './MoneySettingsView'

/**
 * Admin-gating is enforced on the route (beforeLoad) and again on the backend (403), so this component
 * assumes an admin.
 */
export function MoneySettings() {
  const { data: settings, isLoading, error, refetch } = useMoneyPoolSettings()
  const save = useSetMoneyPoolSettings()
  const { t } = useTranslation()

  return (
    <MoneySettingsView
      settings={settings}
      isLoading={isLoading}
      isError={!!error}
      onRetry={() => void refetch()}
      isSaving={save.isPending}
      saved={save.isSuccess}
      error={save.error ? t('moneySettings.saveFailed') : null}
      onSave={(next) => save.mutate(next)}
    />
  )
}
