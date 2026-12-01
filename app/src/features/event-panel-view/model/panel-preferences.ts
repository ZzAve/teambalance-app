import {
  appPreferenceKey,
  readPreference,
  writePreference,
  type PreferenceStorage,
} from '@shared/preferences/preferences'

export interface PanelPreferences {
  /** Start every card's roster panel open. Affordable only because the list carries attendances. */
  defaultExpanded: boolean
}

const PREFERENCE_NAME = 'event-panel'

/** Collapsed — the behaviour every member had before this preference existed. */
export function defaultPanelPreferences(): PanelPreferences {
  return { defaultExpanded: false }
}

export function parsePanelPreferences(raw: unknown): PanelPreferences | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null
  const value = raw as Record<string, unknown>
  return { defaultExpanded: value.defaultExpanded === true }
}

/** The member's stored preferences, or the defaults — never a throw. */
export function readPanelPreferences(storage: PreferenceStorage | null): PanelPreferences {
  return (
    readPreference(storage, appPreferenceKey(PREFERENCE_NAME), parsePanelPreferences) ??
    defaultPanelPreferences()
  )
}

export function writePanelPreferences(
  storage: PreferenceStorage | null,
  preferences: PanelPreferences,
): void {
  writePreference(storage, appPreferenceKey(PREFERENCE_NAME), preferences)
}
