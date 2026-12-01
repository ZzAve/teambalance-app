import type { AttendanceEntry } from '@shared/api/events'
import { i18n } from '@shared/i18n/i18n'

/**
 * The name to show after "set by" on an attendee row, or `null` when no attribution should show —
 * which doubles as the marker-dot predicate (⑪): the dot shows exactly when this returns a name.
 */
export function attributionName(attendance: AttendanceEntry, all: AttendanceEntry[]): string | null {
  const { changedBy } = attendance
  if (changedBy == null || changedBy === attendance.userId || attendance.state === 'NOT_RESPONDED') return null
  return setByName(changedBy, all)
}

/** The name of the Member behind [changedBy], resolved from the event's attendance list. */
export function setByName(changedBy: string, all: AttendanceEntry[]): string {
  return all.find((a) => a.userId === changedBy)?.displayName ?? i18n.t('attribution.teammate')
}
