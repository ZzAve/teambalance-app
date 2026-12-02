import { i18n } from '@shared/i18n/i18n'

// The backend owns the authoritative event-write validation; these only shape the form (range sanity +
// dirty/warning state).

export interface SeasonBounds {
  start?: string
  end?: string
}

// Treat empty strings (cleared date inputs) as "unset" so '' and undefined compare equal.
function normalize(value?: string): string | undefined {
  return value ? value : undefined
}

export function isSeasonConfigured(bounds: SeasonBounds): boolean {
  return normalize(bounds.start) !== undefined || normalize(bounds.end) !== undefined
}

export function validateSeasonRange(bounds: SeasonBounds): string | null {
  const start = normalize(bounds.start)
  const end = normalize(bounds.end)
  if (start && end && end < start) {
    return i18n.t('teamSettings.rangeError')
  }
  return null
}

export function seasonChanged(saved: SeasonBounds, draft: SeasonBounds): boolean {
  return normalize(saved.start) !== normalize(draft.start) || normalize(saved.end) !== normalize(draft.end)
}
