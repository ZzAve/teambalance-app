import { patchCachedEvent, type CachedEvents as CachedEventShapes } from './event-cache'
import type { AttendanceEntry, AttendanceSummary, EventDetail } from './events'

type AttendanceState = AttendanceEntry['state']

const SUMMARY_FIELD: Record<AttendanceState, keyof Omit<AttendanceSummary, 'roleBreakdown'>> = {
  ATTENDING: 'attending',
  MAYBE: 'maybe',
  ABSENT: 'absent',
  NOT_RESPONDED: 'notResponded',
}

export function applyOptimisticAttendance(
  event: EventDetail | undefined,
  userId: string,
  state: AttendanceState,
  actorId: string | null,
): EventDetail | undefined {
  if (!event) return event

  const previous = event.attendances.find((a) => a.userId === userId)
  if (!previous) return event

  const summary = { ...event.attendanceSummary }
  if (previous.state !== state) {
    const from = SUMMARY_FIELD[previous.state]
    const to = SUMMARY_FIELD[state]
    summary[from] = Math.max(0, summary[from] - 1)
    summary[to] = summary[to] + 1
  }

  return {
    ...event,
    attendanceSummary: summary,
    myState: userId === actorId ? state : event.myState,
    attendances: event.attendances.map((a) =>
      a.userId === userId ? { ...a, state, changedBy: actorId ?? undefined } : a,
    ),
  }
}

type CachedEvents = CachedEventShapes<EventDetail>

export function applyOptimisticAttendanceToCache<T extends CachedEvents>(
  cached: T,
  eventId: string,
  userId: string,
  state: AttendanceState,
  actorId: string | null,
): T {
  return patchCachedEvent<EventDetail, T>(
    cached,
    eventId,
    (e) => applyOptimisticAttendance(e, userId, state, actorId) ?? e,
  )
}
