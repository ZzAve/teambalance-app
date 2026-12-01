import { patchCachedEvent, type CachedEvents as CachedEventShapes } from './event-cache'
import type { AttendanceEntry, AttendanceSummary, EventDetail } from './events'

type AttendanceState = AttendanceEntry['state']

const SUMMARY_FIELD: Record<AttendanceState, keyof Omit<AttendanceSummary, 'roleBreakdown'>> = {
  ATTENDING: 'attending',
  MAYBE: 'maybe',
  ABSENT: 'absent',
  NOT_RESPONDED: 'notResponded',
}

/**
 * The summary counters move with the entry: the old state loses one, the new state gains one. Any
 * surface showing a response *and* a headcount together (the Next Up hero's "10 going · you're in")
 * would otherwise contradict itself for the round-trip between the tap and `onSettled`. Counters
 * never go below zero, so a summary that is already out of step with the entries cannot be driven
 * negative.
 *
 * Only an existing entry is patched: a first-time responder has no row in `attendances`, and the
 * mutation carries no `displayName`/`role` to synthesise a complete one, so an unknown user is a
 * no-op (the server reconciliation on `onSettled` fills that case in). The update is immutable —
 * the original event and its entries are never touched, so a rollback can restore the snapshot.
 *
 * **`roster` is deliberately left alone** (#219). Its counts could be moved the same way the summary
 * counters are, but `openSlots` and `state` could not: deriving those means re-implementing the
 * layered, position-priority status the backend owns as its single tested authority, and a second
 * implementation here would be free to drift from it. Patching the counts while leaving the status
 * behind would be worse still — an internally inconsistent roster rather than a merely stale one.
 * So the roster stays exactly as the server last computed it and reconciles on `onSettled`.
 *
 * That is a real, if brief, lag on any surface rendering the roster next to the summary, and since
 * #271 those surfaces are no longer tucked away: the readiness verdict sits on every card row and on
 * the Next Up hero, and the detail page pins the roster bar above the fold. What bounds the lag is
 * the `pending` state (⑤) — while the write is in flight callers dim the badge rather than assert a
 * stale verdict as current — and one round-trip. If that ever stops being enough, the fix is for the
 * server to return the recomputed roster from the attendance write, not for this function to start
 * deriving one.
 */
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
