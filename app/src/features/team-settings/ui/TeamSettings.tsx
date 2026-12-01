import { useTranslation } from 'react-i18next'
import { useSeason, useSetSeason } from '@shared/api/season'
import { TeamSettingsView } from './TeamSettingsView'

export function TeamSettings() {
  const { t } = useTranslation()
  const { data: season, isLoading, error } = useSeason()
  const setSeason = useSetSeason()

  return (
    <TeamSettingsView
      season={season ? { start: season.start, end: season.end } : undefined}
      isLoading={isLoading}
      isError={!!error}
      isSaving={setSeason.isPending}
      error={setSeason.error ? t('teamSettings.saveFailed') : null}
      onSave={(bounds) => setSeason.mutate(bounds)}
    />
  )
}
