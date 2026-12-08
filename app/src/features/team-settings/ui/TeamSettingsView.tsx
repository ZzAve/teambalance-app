import { useTranslation } from 'react-i18next'
import { useState } from 'react'
import { Button } from '@shared/ui/button'
import { Input } from '@shared/ui/input'
import { Label } from '@shared/ui/label'
import { QueryErrorState } from '@shared/ui/QueryErrorState'
import { Skeleton } from '@shared/ui/skeleton'
import type { SeasonInput } from '@shared/api/season'
import { isSeasonConfigured, seasonChanged, validateSeasonRange, type SeasonBounds } from '../lib/season'

interface TeamSettingsViewProps {
  season?: SeasonBounds
  isLoading?: boolean
  isError?: boolean
  onRetry: () => void
  isSaving?: boolean
  /** The last save succeeded; shown as "Saved" until the draft changes again. */
  saved?: boolean
  error?: string | null
  onSave: (bounds: SeasonInput) => void
}

export function TeamSettingsView({ season = {}, isLoading, isError, onRetry, isSaving, saved, error, onSave }: TeamSettingsViewProps) {
  const { t } = useTranslation()
  const [start, setStart] = useState(season.start ?? '')
  const [end, setEnd] = useState(season.end ?? '')

  const draft: SeasonBounds = { start, end }
  const rangeError = validateSeasonRange(draft)
  const dirty = seasonChanged(season, draft)
  const showWarning = dirty && (isSeasonConfigured(season) || isSeasonConfigured(draft))

  const handleSave = () => {
    if (rangeError || !dirty) return
    onSave({ start: start || undefined, end: end || undefined })
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <p className="mt-1 text-small text-muted-foreground">
          {t('teamSettings.intro')}
        </p>
      </div>

      {isLoading && (
        <div role="status" aria-busy="true" className="flex flex-col gap-4">
          <span className="sr-only">{t('account.loading')}</span>
          <div className="flex flex-wrap gap-4">
            {[0, 1].map((i) => (
              <div key={i} className="flex flex-col gap-1">
                <Skeleton className="h-4 w-20" />
                <Skeleton className="h-10 w-48" />
              </div>
            ))}
          </div>
          <Skeleton className="h-10 w-32" />
        </div>
      )}
      {isError && <QueryErrorState inline className="mt-0" title={t('teamSettings.loadFailed')} onRetry={onRetry} />}

      {!isLoading && !isError && (
        <>
          {!isSeasonConfigured(season) && !dirty && (
            <p className="text-small text-muted-foreground">{t('teamSettings.noSeason')}</p>
          )}

          <div className="flex flex-wrap gap-4">
            <div className="flex flex-col gap-1">
              <Label htmlFor="season-start">{t('teamSettings.start')}</Label>
              <Input
                id="season-start"
                type="date"
                value={start}
                max={end || undefined}
                onChange={(e) => setStart(e.target.value)}
                className="w-48"
              />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="season-end">{t('teamSettings.end')}</Label>
              <Input
                id="season-end"
                type="date"
                value={end}
                min={start || undefined}
                onChange={(e) => setEnd(e.target.value)}
                className="w-48"
              />
            </div>
          </div>

          {rangeError && <p className="text-small text-red-ink">{rangeError}</p>}

          {showWarning && !rangeError && (
            <p className="rounded-lg border border-gold/40 bg-gold/10 px-3 py-2 text-small text-foreground" role="alert">
              {t('teamSettings.warning')}
            </p>
          )}

          {error && <p role="alert" className="text-small text-red-ink">{error}</p>}

          <div className="flex items-center gap-3">
            <Button disabled={isSaving || !dirty || !!rangeError} onClick={handleSave}>
              {isSaving ? t('teamSettings.saving') : t('teamSettings.save')}
            </Button>
            {/* Same as the money pool settings: an inline status beside Save, announced politely. */}
            <p role="status" className="text-small text-muted-foreground">
              {saved && !dirty ? t('teamSettings.saved') : ''}
            </p>
          </div>
        </>
      )}
    </div>
  )
}
