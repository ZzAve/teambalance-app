export interface PreferenceStorage {
  getItem: (key: string) => string | null
  setItem: (key: string, value: string) => void
}

const PREFIX = 'tb.pref'

export function teamPreferenceKey(teamSlug: string, name: string): string {
  return `${PREFIX}.${teamSlug}.${name}`
}

export function appPreferenceKey(name: string): string {
  return `${PREFIX}.${name}`
}

/**
 * The stored preference, or `null` for anything that is not one: nothing written yet, malformed
 * JSON, a shape `parse` rejects, or storage that refuses to be read (Safari private mode throws on
 * access). The caller decides what "nothing stored" means — for every consumer so far it means
 * "the defaults", which is the state a member who never touched the control would have had.
 */
export function readPreference<T>(
  storage: PreferenceStorage | null | undefined,
  key: string,
  parse: (raw: unknown) => T | null,
): T | null {
  try {
    const stored = storage?.getItem(key)
    return stored === null || stored === undefined ? null : parse(JSON.parse(stored))
  } catch {
    return null
  }
}

/** Persists the preference. Swallows: storage being unavailable only costs the member a reload. */
export function writePreference(
  storage: PreferenceStorage | null | undefined,
  key: string,
  value: unknown,
): void {
  try {
    storage?.setItem(key, JSON.stringify(value))
  } catch {
    // Storage unavailable (private mode, quota, disabled cookies) — the choice just won't survive
    // a reload. The current session keeps it.
  }
}

/** `localStorage` where there is one, `null` where reading it at all throws (cookies blocked). */
export function browserPreferenceStorage(): PreferenceStorage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage
  } catch {
    return null
  }
}
