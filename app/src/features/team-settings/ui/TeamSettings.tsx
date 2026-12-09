import { useTranslation } from 'react-i18next'
import { useSeason, useSetSeason } from '@shared/api/season'
import { TeamSettingsView } from './TeamSettingsView'

/**
 * Admin-gating is enforced on the route (beforeLoad) and again on the backend (403), so this component
 * assumes an admin.
 */
export function TeamSettings() {
  const { t } = useTranslation()
  const { data: season, isLoading, error, refetch } = useSeason()
  const setSeason = useSetSeason()

  return (
    <TeamSettingsView
      // The draft is seeded once, so mount the form only after the season has loaded.
      key={season ? 'loaded' : 'loading'}
      season={season ? { start: season.start, end: season.end } : undefined}
      isLoading={isLoading}
      isError={!!error}
      onRetry={() => void refetch()}
      isSaving={setSeason.isPending}
      saved={setSeason.isSuccess}
      error={setSeason.error ? t('teamSettings.saveFailed') : null}
      onSave={(bounds) => setSeason.mutate(bounds)}
    />
  )
}
