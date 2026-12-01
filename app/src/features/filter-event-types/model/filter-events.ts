import type { Event } from '@shared/api/events'
import type { AttendanceState } from '@features/attendance-toggle/ui/AttendanceToggle'
import { turnoutBucket, type TurnoutBucket } from './turnout'

export function filterEvents(
    events: Event[],
    activeTypeIds: Set<string>,
    activeStates: Set<AttendanceState>,
    activeTurnouts: Set<TurnoutBucket>,
): Event[] {
    return events.filter(
        (event) =>
            activeTypeIds.has(event.eventType.id) &&
            activeStates.has(event.myState) &&
            activeTurnouts.has(turnoutBucket(event.roster.state)),
    )
}
