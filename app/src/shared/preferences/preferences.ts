/**
 * The consumer supplies its own `parse`, because a preference read back off disk is untrusted input:
 * it may have been written by an older build, a newer one, or a member poking at devtools.
 *
 * This is the shared *mechanism*. Each consumer owns its own shape and its own plain zustand store
 * (no `persist` middleware — see `shared/theme/theme-store.ts` for the precedent).
 */

export interface PreferenceStorage {
  getItem: (key: string) => string | null
  setItem: (key: string, value: string) => void
}

const PREFIX = 'tb.pref'

/**
 * A per-team key. Preferences are per team, not per member-across-teams: someone who plays in two
 * teams must not carry one team's event-type filter into the other (ADR-0030 §4).
 */
export function teamPreferenceKey(teamSlug: string, name: string): string {
  return `${PREFIX}.${teamSlug}.${name}`
}

/**
 * An app-wide key, for a preference that is a *taste* rather than a position.
 *
 * The distinction is ADR-0030 §3's, and it decides the scope as well as the storage: filter state is
 * "where was I", which is genuinely per team — someone who plays in two teams must not carry one
 * team's event-type filter into the other. A display preference is "how do I like this", which
 * follows the member everywhere, the same way `tb-theme` always has. Nobody wants roster pips in one
 * team and names in the other; being asked to set it again per team is the bug, not the feature.
 */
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
