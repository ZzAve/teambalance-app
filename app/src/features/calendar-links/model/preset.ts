import { ALL_ATTENDANCE_STATES } from '@entities/event/lib/attendance-states'
import type { AttendanceState, CalendarLink } from '@shared/api/calendar-links'

export type Preset = 'me' | 'partner' | 'custom'

export interface LinkOptions {
  attendanceStates: AttendanceState[]
  showAttendancePrefix: boolean
  calendarNameSuffix: string | undefined
  /** Undefined is every type, including ones created later; a list is an explicit allowlist. */
  eventTypeIds: string[] | undefined
}

export const PRESET_OPTIONS: Record<Exclude<Preset, 'custom'>, LinkOptions> = {
  me: {
    attendanceStates: ALL_ATTENDANCE_STATES,
    showAttendancePrefix: true,
    calendarNameSuffix: undefined,
    eventTypeIds: undefined,
  },
  partner: {
    attendanceStates: ['ATTENDING'],
    showAttendancePrefix: false,
    calendarNameSuffix: 'Partner',
    eventTypeIds: undefined,
  },
}

/**
 * Which preset a set of options matches. The states, the prefix and the event types decide it: a
 * Partner link renamed "Sanne" is still a Partner link, but one limited to some types is Custom,
 * since both presets serve every type.
 */
export function presetOf({ attendanceStates, showAttendancePrefix, eventTypeIds }: LinkOptions): Preset {
  if (eventTypeIds !== undefined) return 'custom'
  const states = new Set(attendanceStates)
  if (showAttendancePrefix && ALL_ATTENDANCE_STATES.every((state) => states.has(state))) return 'me'
  if (!showAttendancePrefix && states.size === 1 && states.has('ATTENDING')) return 'partner'
  return 'custom'
}

export function optionsOf(link: CalendarLink): LinkOptions {
  return {
    attendanceStates: link.attendanceStates,
    showAttendancePrefix: link.showAttendancePrefix,
    calendarNameSuffix: link.calendarNameSuffix ?? undefined,
    eventTypeIds: link.eventTypeIds ?? undefined,
  }
}
