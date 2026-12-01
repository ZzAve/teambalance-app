import type { Event } from '@shared/api/events'

export function eligibleEvents(
  events: Event[] | undefined,
  activeTypeIds: Set<string>,
  now: Date,
): Event[] {
  if (!events) return []
  return events.filter(
    (event) =>
      activeTypeIds.has(event.eventType.id) &&
      event.myState === 'NOT_RESPONDED' &&
      new Date(event.startTime) >= now,
  )
}
