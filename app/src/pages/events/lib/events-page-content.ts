import type { Event } from '@shared/api/events'
import type { AttendanceState } from '@features/attendance-toggle/ui/AttendanceToggle'
import { selectHeroEvent } from '@entities/event/lib/next-event'
import { filterEvents } from '@features/filter-event-types/model/filter-events'
import { hasTurnoutTargets, type TurnoutBucket } from '@features/filter-event-types/model/turnout'
import { emptyEventsMessage } from '@features/filter-event-types/model/empty-message'
import { eligibleEvents } from '@features/bulk-attend/lib/eligible-event-ids'

export interface EventsPageInput {
  events: Event[] | undefined
  allTypeIds: string[] | undefined
  activeTypeIds: Set<string>
  activeStates: Set<AttendanceState>
  activeTurnouts: Set<TurnoutBucket>
  showPast: boolean
  now: Date
  isLoading: boolean
  error: unknown
}

export interface EventsPageContent {
  heroEvent: Event | null
  listEvents: Event[]
  bulkAttendEvents: Event[]
  showTurnout: boolean
  resultCount: number
  emptyMessage: string
  isLoading: boolean
  error: unknown
}

export function eventsPageContent({
  events,
  allTypeIds,
  activeTypeIds,
  activeStates,
  activeTurnouts,
  showPast,
  now,
  isLoading,
  error,
}: EventsPageInput): EventsPageContent {
  const loaded = events ?? []
  const filtered = allTypeIds ? filterEvents(loaded, activeTypeIds, activeStates, activeTurnouts) : loaded
  const sorted = [...filtered].sort((a, b) => a.startTime.localeCompare(b.startTime))

  const heroEvent = showPast ? null : selectHeroEvent(sorted, now)
  const listEvents = heroEvent ? sorted.filter((e) => e.id !== heroEvent.id) : sorted

  return {
    heroEvent,
    listEvents,
    bulkAttendEvents: eligibleEvents(listEvents, activeTypeIds, now),
    showTurnout: hasTurnoutTargets(loaded),
    resultCount: sorted.length,
    emptyMessage: emptyEventsMessage({
      hasHero: heroEvent !== null,
      showPast,
      activeTypeIds,
      allTypeIds: allTypeIds ?? [],
      activeStates,
      activeTurnouts,
    }),
    isLoading: heroEvent ? false : isLoading,
    error: heroEvent ? undefined : error,
  }
}
