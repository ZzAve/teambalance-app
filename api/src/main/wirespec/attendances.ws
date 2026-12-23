type SetAttendanceRequest {
    state: AttendanceState
}

type Attendance {
    id: String,
    eventId: String,
    userId: String,
    displayName: String,
    role: String,
    state: AttendanceState,
    changedBy: String,
    updatedAt: DateTimestampWithTimezone
}

// NOT_RESPONDED is refused with 400: it is the absence of a row, never a stored answer.
endpoint SetAttendance PUT SetAttendanceRequest /api/events/{eventId: String}/attendances/{userId: String} -> {
    200 -> Attendance
    400 -> Unit
    404 -> Unit
}

// Bulk Attend (ADR-0020): a top-level batch resource - the operation spans events, so none can host it. The client names the exact ids; the server creates a row iff the member has none and the event has not started. NOT_RESPONDED is refused with 400, as on SetAttendance.
type BulkAttendanceRequest {
    userId: String,
    eventIds: String[],
    state: AttendanceState
}

// Undo is a reciprocal DELETE, not a second POST: the non-destructive guard on POST would skip the now-ATTENDING rows Undo has to reach.
type BulkAttendanceUndoRequest {
    userId: String,
    eventIds: String[]
}

// The ids actually written (or deleted), a subset of those requested since a race may have filled a blank since the list loaded. The client feeds these back as the Undo payload.
type BulkAttendanceResult {
    eventIds: String[]
}

endpoint BulkAttend POST BulkAttendanceRequest /api/attendances/batch -> {
    200 -> BulkAttendanceResult
    400 -> Unit
}

endpoint BulkUndoAttend DELETE BulkAttendanceUndoRequest /api/attendances/batch -> {
    200 -> BulkAttendanceResult
}

enum AttendanceSetterKind {
    MEMBER, FORMER_MEMBER, PLATFORM_ADMIN
}

// memberId and displayName are set for MEMBER only. FORMER_MEMBER is a Member who left ("a teammate"); PLATFORM_ADMIN is a write under Act-as.
type AttendanceSetter {
    kind: AttendanceSetterKind,
    memberId: String?,
    displayName: String?
}

// confirmation: same state as the change before it, by another setter.
type AttendanceChange {
    state: AttendanceState,
    changedAt: DateTimestampWithTimezone,
    setter: AttendanceSetter,
    confirmation: Boolean
}

type AttendanceHistory {
    changes: AttendanceChange[]
}

// Attendance History (ADR-0052): one Member's changes on one Event, newest first. Any Member of the Team may read it.
endpoint GetAttendanceHistory GET /api/events/{eventId: String}/attendances/{userId: String}/history -> {
    200 -> AttendanceHistory
    404 -> Unit
}

// Admin-only. Deletes every member's response row on one event, so each member reads as NOT_RESPONDED again (for example after the date moved). Substitutes stay on the event.
endpoint ResetAttendance DELETE /api/events/{eventId: String}/attendances -> {
    204 -> Unit
    404 -> Unit
}
