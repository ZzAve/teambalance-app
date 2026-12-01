import type { Event } from '@shared/api/events'
import { RELATIVE_WINDOW_DAYS, calendarDaysUntil } from './relative-event-label'

/**
 * The event the Next Up hero should render, or `null` when there should be no hero at all.
 *
 * Callers pass the *filtered* list in chronological order and must drop the returned event
 * from the list below so it is not rendered twice.
 *
 * The list must hold no history.
 */
export function selectHeroEvent(upcomingEvents: Event[], now: Date): Event | null {
  const first = upcomingEvents.at(0)
  if (first === undefined) return null
  return calendarDaysUntil(first.startTime, now) <= RELATIVE_WINDOW_DAYS ? first : null
}
