type DateTimestampWithTimezone = String

enum AttendanceState {
    ATTENDING,
    MAYBE,
    ABSENT,
    NOT_RESPONDED
}

// Level-3 edit/delete scope (ADR-0014): row-reassignment + field updates over a recurring_group. Default THIS.
enum EventSeriesScope {
    THIS,
    THIS_AND_FOLLOWING,
    ALL
}

type EventTypeSummary {
    id: String,
    name: String,
    color: String?
}

type EventReference {
    title: String?,
    url: String
}

type RoleCount {
    role: String,
    attending: Integer
}

// The layered, position-priority status of an event's roster. Position targets decide it whenever there are any — a lineup short of a setter is short of a setter however many people are coming in total — and a headcount set alongside them shows only as the panel's secondary "X/Y going". OFF renders no panel; TALLY_ONLY renders rows but no chip.
enum RosterState {
    OFF,
    TALLY_ONLY,
    HEADCOUNT_SHORT,
    HEADCOUNT_FULL,
    LINEUP_SET,
    SPOTS_OPEN,
    CRITICAL
}

// One row of the roster panel. `required` is null for a position that is merely attended, not targeted; those rows show a plain count instead of pips. Attending beyond required is the surplus the panel renders as "+N". `kind` marks a STAFF row as excluded from the headcount — shown, not counted (#281).
type RosterPosition {
    id: String,
    label: String,
    required: Integer?,
    attending: Integer,
    kind: PositionKind
}

// The event's roster, computed server-side so the status arithmetic has ONE tested home and the client only maps numbers to chip text, colour and pips. Rows are the positions with a target OR at least one attendee, in the position vocabulary's order; an untargeted empty position is omitted rather than rendered as a zero. `openSlots` is how many more people the DRIVING target needs — the sum of unmet position slots when positions are targeted, else the headcount shortfall. `unassignedAttending` drives the "N going haven't set a position" nudge; those attendees count toward the total but can fill no targeted slot. The three attending counts partition the attendees so the client subtracts nothing: `totalAttending` is how many people are coming, `playingAttending` is the number `totalTarget` is measured against, and `staffAttending` is the rest (#281) — with tracking off there is no target for staff to be excluded from, so the split is not drawn and every attendee is reported as playing. `substituteAttending` is how many of `totalAttending` are Substitutes (ADR-0033): they fill spots like anyone attending, and the Roster bar names them as "+ N substitutes".
type EventRoster {
    trackRoster: Boolean,
    totalTarget: Integer?,
    totalAttending: Integer,
    playingAttending: Integer,
    staffAttending: Integer,
    substituteAttending: Integer,
    positions: RosterPosition[],
    unassignedAttending: Integer,
    openSlots: Integer,
    state: RosterState
}

type AttendanceSummary {
    attending: Integer,
    maybe: Integer,
    absent: Integer,
    notResponded: Integer,
    roleBreakdown: RoleCount[]
}

// `myState` is the authenticated caller's own resolved attendance. The listing already resolves every member's state for the summary, so it costs no extra query; without it the list carries only aggregate counts and the client cannot tell which events it is Not Responded on (what Bulk Attend selects over, ADR-0020). `attendances` is every current member, non-responders included, so the events list can show who is coming without a per-card detail fetch (ADR-0030 decisions 5-8). It costs no query either - the listing already resolves the whole picture per event for the summary - but it does take an event from roughly 1KB to roughly 8.8KB, which ADR-0030 decision 8 accepts deliberately and provisionally while we find out which view members use. The named exit is a list-only entry type dropping the fields no component reads - `id` and `updatedAt`, but no longer `changedBy`: the card resolves its `set by ...` attribution from these rows (#271), so dropping that one costs the list a feature or costs the contract a per-event projection of it. With it here, Event and EventDetail now carry the same fields - EventDetail stays a distinct type because the two are expected to diverge again when that exit is taken.
type Event {
    id: String,
    eventType: EventTypeSummary,
    title: String,
    description: String?,
    startTime: DateTimestampWithTimezone,
    endTime: DateTimestampWithTimezone,
    location: String?,
    references: EventReference[],
    recurringGroup: String?,
    attendanceSummary: AttendanceSummary,
    attendances: AttendanceEntry[],
    substitutes: SubstituteEntry[],
    myState: AttendanceState,
    rosterOverride: RosterRequirement?,
    roster: EventRoster
}

type EventDetail {
    id: String,
    eventType: EventTypeSummary,
    title: String,
    description: String?,
    startTime: DateTimestampWithTimezone,
    endTime: DateTimestampWithTimezone,
    location: String?,
    references: EventReference[],
    recurringGroup: String?,
    attendanceSummary: AttendanceSummary,
    attendances: AttendanceEntry[],
    substitutes: SubstituteEntry[],
    myState: AttendanceState,
    rosterOverride: RosterRequirement?,
    roster: EventRoster
}

// `changedBy` is the user id of whoever last set this row (ADR-0003 trust-based editing, so it may be a teammate); it and `updatedAt` are null for a member with no response row (NOT_RESPONDED). The client compares `changedBy` to `userId` and only shows attribution when they differ. `photoVersion` is the member's Team Photo version, as on Member (ADR-0038); null shows initials. `hasAccount` is as on Member (ADR-0051).
type AttendanceEntry {
    id: String,
    userId: String,
    displayName: String,
    role: String,
    state: AttendanceState,
    changedBy: String?,
    updatedAt: DateTimestampWithTimezone?,
    photoVersion: String?,
    hasAccount: Boolean
}

// A Substitute on this Event (ADR-0033). Only those a Member has added appear, so there is always a row behind the entry: `state` is never NOT_RESPONDED and the attribution is always present. They are not in `attendanceSummary`, which counts Members only.
type SubstituteEntry {
    substituteId: String,
    name: String,
    position: MemberPosition?,
    state: AttendanceState,
    changedBy: String,
    updatedAt: DateTimestampWithTimezone
}

type EventList {
    events: Event[]
}

// `rosterOverride` absent (null) means this event INHERITS its type's default, and keeps inheriting: editing that default later moves every inheriting event with it. A present override is a whole replacement of the default, never a patch of it — so there is no partial inheritance to reason about.
type CreateEventRequest {
    eventTypeId: String,
    title: String,
    description: String?,
    startTime: DateTimestampWithTimezone,
    endTime: DateTimestampWithTimezone,
    location: String?,
    references: EventReference[]?,
    rosterOverride: RosterRequirement?
}

type UpdateEventRequest {
    eventTypeId: String,
    title: String,
    description: String?,
    startTime: DateTimestampWithTimezone,
    endTime: DateTimestampWithTimezone,
    location: String?,
    references: EventReference[]?,
    rosterOverride: RosterRequirement?
}

endpoint ListEvents GET /api/events ? {include-past: Boolean} -> {
    200 -> EventList
}

endpoint CreateEvent POST CreateEventRequest /api/events -> {
    201 -> Event
}

endpoint GetEvent GET /api/events/{id: String} -> {
    200 -> EventDetail
    404 -> Unit
}

endpoint UpdateEvent PUT UpdateEventRequest /api/events/{id: String} ? {scope: EventSeriesScope?} -> {
    200 -> EventList
    404 -> Unit
}

endpoint DeleteEvent DELETE /api/events/{id: String} ? {scope: EventSeriesScope?} -> {
    204 -> Unit
    404 -> Unit
}
