import type { Event, RosterState } from '@shared/api/events'

export type TurnoutBucket = 'missing-position' | 'spots-open' | 'covered' | 'no-target'

export const ALL_TURNOUT_BUCKETS: TurnoutBucket[] = [
    'missing-position',
    'spots-open',
    'covered',
    'no-target',
]

export const TURNOUT_BY_STATE: Record<RosterState, TurnoutBucket> = {
    CRITICAL: 'missing-position',
    SPOTS_OPEN: 'spots-open',
    HEADCOUNT_SHORT: 'spots-open',
    LINEUP_SET: 'covered',
    HEADCOUNT_FULL: 'covered',
    TALLY_ONLY: 'no-target',
    OFF: 'no-target',
}

export function turnoutBucket(state: RosterState): TurnoutBucket {
    return TURNOUT_BY_STATE[state]
}

export function hasTurnoutTargets(events: Event[]): boolean {
    return events.some((event) => turnoutBucket(event.roster.state) !== 'no-target')
}
