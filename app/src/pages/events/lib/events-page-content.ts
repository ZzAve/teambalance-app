import type { Event } from '@shared/api/events'
import type { AttendanceState } from '@features/attendance-toggle/ui/AttendanceToggle'
import { myAnswerSetBy } from '@entities/event/lib/attribution'
import { selectHeroEvent } from '@entities/event/lib/next-event'
import { filterEvents } from '@features/filter-event-types/model/filter-events'
import { ALL_TURNOUT_BUCKETS, hasTurnoutTargets, type TurnoutBucket } from '@features/filter-event-types/model/turnout'
import { ALL_ATTENDANCE_STATES } from '@entities/event/lib/attendance-states'
import { emptyEventsMessage } from '@features/filter-event-types/model/empty-message'
import { eligibleEvents } from '@features/bulk-attend/lib/eligible-event-ids'

export interface EventsPageInput {
  events: Event[] | undefined
  allTypeIds: string[] | undefined
  activeTypeIds: Set<string>
  activeStates: Set<AttendanceState>
  activeTurnouts: Set<TurnoutBucket>
  showPast: boolean
  setByOthersOnly: boolean
  currentMemberId: string | null | undefined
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
  /** Loaded events where a teammate set the viewer's answer, whatever the filters hide. */
  setByOthersCount: number
  emptyMessage: string
  /** Nothing at all to show and no filter to blame: the list is empty because nothing is planned. */
  nothingPlanned: boolean
  isLoading: boolean
  error: unknown
}

/**
 * Everything on the page follows the filter — hero, list and Bulk Attend alike (ADR-0029 §6) — so they
 * are all derived here from the one filtered list, in the order that makes that true: filter, sort,
 * pick the hero, drop it from the list, then read Bulk Attend off the list that remains (#386).
 */
export function eventsPageContent({
  events,
  allTypeIds,
  activeTypeIds,
  activeStates,
  activeTurnouts,
  showPast,
  setByOthersOnly,
  currentMemberId,
  now,
  isLoading,
  error,
}: EventsPageInput): EventsPageContent {
  const loaded = events ?? []
  const setByOthers = new Set(loaded.filter((e) => myAnswerSetBy(e, currentMemberId) !== null))
  const byDimension = allTypeIds ? filterEvents(loaded, activeTypeIds, activeStates, activeTurnouts) : loaded
  const filtered = setByOthersOnly ? byDimension.filter((e) => setByOthers.has(e)) : byDimension
  // The API returns upcoming ascending but "all" descending, and the list is flat, so sort here.
  const sorted = [...filtered].sort((a, b) => a.startTime.localeCompare(b.startTime))

  const heroEvent = showPast ? null : selectHeroEvent(sorted, now)
  const unfiltered =
    !setByOthersOnly &&
    activeTypeIds.size >= (allTypeIds ?? []).length &&
    activeStates.size === ALL_ATTENDANCE_STATES.length &&
    activeTurnouts.size === ALL_TURNOUT_BUCKETS.length
  const listEvents = heroEvent ? sorted.filter((e) => e.id !== heroEvent.id) : sorted

  return {
    heroEvent,
    listEvents,
    bulkAttendEvents: eligibleEvents(listEvents, activeTypeIds, now),
    // Read off the unfiltered list (ADR-0029 §5): narrowing another dimension must not make the
    // group vanish underneath a Turnout selection that is still in effect.
    showTurnout: hasTurnoutTargets(loaded),
    resultCount: sorted.length,
    setByOthersCount: setByOthers.size,
    emptyMessage: emptyEventsMessage({
      hasHero: heroEvent !== null,
      showPast,
      activeTypeIds,
      allTypeIds: allTypeIds ?? [],
      activeStates,
      activeTurnouts,
      setByOthersOnly,
    }),
    nothingPlanned: sorted.length === 0 && unfiltered && !isLoading && !error,
    // A rendered hero IS loaded data — it was pulled out of this very list — so an empty list beneath
    // it means "nothing else", never a failure.
    isLoading: heroEvent ? false : isLoading,
    error: heroEvent ? undefined : error,
  }
}
