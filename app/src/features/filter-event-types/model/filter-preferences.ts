import type { AttendanceState } from '@features/attendance-toggle/ui/AttendanceToggle'
import {
  readPreference,
  teamPreferenceKey,
  writePreference,
  type PreferenceStorage,
} from '@shared/preferences/preferences'
import { ALL_ATTENDANCE_STATES } from '@entities/event/lib/attendance-states'
import { ALL_TURNOUT_BUCKETS, type TurnoutBucket } from './turnout'

interface StoredEventFilters {
  showPast: boolean
  /** Event types switched off. Everything else, present and future, is shown. */
  hiddenTypeIds: string[]
  states: string[]
  turnouts: string[]
}

/** The same four pieces, resolved against what actually exists now. */
export interface RestoredEventFilters {
  showPast: boolean
  hiddenTypeIds: Set<string>
  activeStates: Set<AttendanceState>
  activeTurnouts: Set<TurnoutBucket>
}

const PREFERENCE_NAME = 'event-filters'

const stringArray = (raw: unknown): string[] =>
  Array.isArray(raw) ? raw.filter((item): item is string => typeof item === 'string') : []

export function parseStoredEventFilters(raw: unknown): StoredEventFilters | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null
  const value = raw as Record<string, unknown>
  return {
    showPast: value.showPast === true,
    hiddenTypeIds: stringArray(value.hiddenTypeIds),
    states: stringArray(value.states),
    turnouts: stringArray(value.turnouts),
  }
}

export function restoreSelection<T extends string>(
  stored: readonly string[],
  universe: readonly T[],
): Set<T> {
  const wanted = new Set(stored)
  const kept = universe.filter((member) => wanted.has(member))
  return new Set(kept.length > 0 ? kept : universe)
}

export function reconcileTypeIds(
  hiddenTypeIds: ReadonlySet<string>,
  allTypeIds: readonly string[],
): Set<string> {
  const shown = allTypeIds.filter((id) => !hiddenTypeIds.has(id))
  return new Set(shown.length > 0 ? shown : allTypeIds)
}

/** The inverse, for writing: the types that exist and are not shown. */
export function hiddenTypeIdsOf(
  activeTypeIds: ReadonlySet<string>,
  allTypeIds: readonly string[],
): Set<string> {
  return new Set(allTypeIds.filter((id) => !activeTypeIds.has(id)))
}

/** The unfiltered view: nothing hidden, every answer, every band, upcoming only (ADR-0029 §1). */
export function defaultEventFilters(): RestoredEventFilters {
  return {
    showPast: false,
    hiddenTypeIds: new Set(),
    activeStates: new Set(ALL_ATTENDANCE_STATES),
    activeTurnouts: new Set(ALL_TURNOUT_BUCKETS),
  }
}

/** The team's stored filters, or the unfiltered defaults — never a throw, never a narrower list. */
export function readEventFilters(
  storage: PreferenceStorage | null,
  teamSlug: string,
): RestoredEventFilters {
  const stored = readPreference(
    storage,
    teamPreferenceKey(teamSlug, PREFERENCE_NAME),
    parseStoredEventFilters,
  )
  if (!stored) return defaultEventFilters()
  return {
    showPast: stored.showPast,
    hiddenTypeIds: new Set(stored.hiddenTypeIds),
    activeStates: restoreSelection(stored.states, ALL_ATTENDANCE_STATES),
    activeTurnouts: restoreSelection(stored.turnouts, ALL_TURNOUT_BUCKETS),
  }
}

export function writeEventFilters(
  storage: PreferenceStorage | null,
  teamSlug: string,
  filters: RestoredEventFilters,
): void {
  const stored: StoredEventFilters = {
    showPast: filters.showPast,
    hiddenTypeIds: [...filters.hiddenTypeIds],
    states: [...filters.activeStates],
    turnouts: [...filters.activeTurnouts],
  }
  writePreference(storage, teamPreferenceKey(teamSlug, PREFERENCE_NAME), stored)
}
