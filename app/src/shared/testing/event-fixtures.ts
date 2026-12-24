import type { AttendanceEntry, Event, EventRoster, SubstituteEntry } from '@shared/api/events'
import type { EventTypeItem, RosterRequirement } from '@shared/api/event-types'

export const ROSTER_OFF: RosterRequirement = {
  trackRoster: false,
  totalTarget: undefined,
  positionTargets: [],
}

export const NO_ROSTER: EventRoster = {
  trackRoster: false,
  totalTarget: undefined,
  totalAttending: 0,
  playingAttending: 0,
  staffAttending: 0,
  substituteAttending: 0,
  positions: [],
  unassignedAttending: 0,
  openSlots: 0,
  state: 'OFF',
}

/**
 * Keeps `openSlots` honest against the positions, because the server does not treat them as
 * independent: whenever any position is targeted it derives `openSlots` as the sum of unmet slots
 * (RosterFill.openSlots), so a fixture stating anything else depicts a payload the API cannot emit.
 * That is not a harmless fiction — a story becomes a Chromatic baseline, so an impossible state gets
 * approved as the expected one and a reviewer is asked to sign off on arithmetic the product never
 * produces.
 *
 * So: **derive it when the caller did not ask for one**, which is what a test overriding only
 * `positions` wants, and **throw when the caller states one that contradicts them**, which is the
 * case worth failing loudly. Untargeted positions are left alone — the headcount drives there, and
 * `openSlots` is its shortfall, which says nothing about the rows.
 *
 * `playingAttending` / `staffAttending` are always derived rather than taken (#281), for the same
 * reason and a stricter one: the server splits `totalAttending` by the rows' kinds, so there is no
 * value a caller could legitimately state that derivation would not already give. Deriving beats
 * guarding here because a fixture built by spreading another roster carries those fields whether it
 * means to or not, and a guard would fail it for the copy rather than for anything it asserted.
 */
export function makeRoster(overrides: Partial<EventRoster> = {}): EventRoster {
  const roster = withAttendingSplit(makeRosterUnchecked(overrides))
  const targeted = roster.positions.filter((p) => p.required != null)
  if (targeted.length === 0) return roster

  const unmet = targeted.reduce((sum, p) => sum + Math.max(0, (p.required ?? 0) - p.attending), 0)
  if (!('openSlots' in overrides)) return { ...roster, openSlots: unmet }

  if (unmet !== roster.openSlots) {
    throw new Error(
      `makeRoster: openSlots ${roster.openSlots} contradicts its positions, which leave ${unmet} ` +
        `slot(s) unmet. The server sums unmet slots whenever positions are targeted, so this ` +
        `roster could never arrive from the API. Fix the number, or drop the targets if the ` +
        `fixture means to exercise the headcount axis instead.`,
    )
  }
  return roster
}

function withAttendingSplit(roster: EventRoster): EventRoster {
  const staff = roster.trackRoster
    ? roster.positions.filter((p) => p.kind === 'STAFF').reduce((sum, p) => sum + p.attending, 0)
    : 0
  return { ...roster, playingAttending: roster.totalAttending - staff, staffAttending: staff }
}

function makeRosterUnchecked(overrides: Partial<EventRoster> = {}): EventRoster {
  return {
    trackRoster: true,
    totalTarget: undefined,
    totalAttending: 4,
    playingAttending: 4,
    staffAttending: 0,
    substituteAttending: 0,
    positions: [
      { id: 'pos-setter', label: 'Setter', required: 2, attending: 2, kind: 'PLAYING' },
      { id: 'pos-libero', label: 'Libero', required: 1, attending: 1, kind: 'PLAYING' },
      { id: 'pos-middle', label: 'Middle', required: 2, attending: 1, kind: 'PLAYING' },
    ],
    unassignedAttending: 0,
    openSlots: 1,
    state: 'SPOTS_OPEN',
    ...overrides,
  }
}

export function makeEventType(overrides: Partial<EventTypeItem> = {}): EventTypeItem {
  return {
    id: 'et-1',
    name: 'Training',
    color: '#249E6C',
    archived: false,
    rosterDefault: ROSTER_OFF,
    ...overrides,
  }
}

export function makeAttendee(
  userId: string,
  displayName: string,
  role: string,
  overrides: Partial<AttendanceEntry> = {},
): AttendanceEntry {
  return {
    id: userId,
    userId,
    displayName,
    role,
    state: 'ATTENDING',
    changedBy: undefined,
    updatedAt: undefined,
    photoVersion: undefined, hasAccount: true,
    ...overrides,
  }
}

export function makeSubstitute(
  substituteId: string,
  name: string,
  overrides: Partial<SubstituteEntry> = {},
): SubstituteEntry {
  return {
    substituteId,
    name,
    position: undefined,
    state: 'ATTENDING',
    changedBy: 'u-me',
    updatedAt: '2026-08-01T12:00:00Z',
    ...overrides,
  }
}

export function makeEvent(overrides: Partial<Event> = {}): Event {
  return {
    id: 'evt-002',
    eventType: { id: 'et-1', name: 'Match', color: '#3b82f6' },
    title: 'League Match vs Smash United',
    description: undefined,
    startTime: '2026-07-01T18:00:00+02:00',
    endTime: '2026-07-01T20:00:00+02:00',
    location: undefined,
    references: [],
    recurringGroup: undefined,
    attendanceSummary: {
      attending: 5,
      maybe: 1,
      absent: 0,
      notResponded: 2,
      roleBreakdown: [
        { role: 'Outside Hitter', attending: 2 },
        { role: 'Libero', attending: 1 },
        { role: 'Opposite', attending: 1 },
        { role: 'Setter', attending: 1 },
      ],
    },
    attendances: [],
    substitutes: [],
    myState: 'NOT_RESPONDED',
    rosterOverride: undefined,
    roster: NO_ROSTER,
    ...overrides,
  }
}
