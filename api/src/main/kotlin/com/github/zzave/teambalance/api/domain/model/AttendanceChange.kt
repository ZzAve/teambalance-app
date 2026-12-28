package com.github.zzave.teambalance.api.domain.model

import java.time.Instant

/** One Attendance Change (ADR-0052): the new state, who set it and when. */
data class AttendanceChange(val state: AttendanceState, val changedBy: MemberId, val changedAt: Instant)

/** Who set an Attendance Change, as far as the Team can still name them. */
sealed interface AttendanceSetter {
    data class Member(val id: MemberId, val name: DisplayName) : AttendanceSetter

    /** A Member who left the Team. */
    data object FormerMember : AttendanceSetter

    /** A write under Act-as. */
    data object PlatformAdmin : AttendanceSetter
}

data class AttendanceHistoryEntry(val change: AttendanceChange, val setter: AttendanceSetter, val confirmation: Boolean)

/** Takes the changes oldest first, returns them newest first, each with whether it is a confirmation. */
fun List<AttendanceChange>.withConfirmations(): List<Pair<AttendanceChange, Boolean>> =
    mapIndexed { i, change ->
        val previous = getOrNull(i - 1)
        change to (previous != null && previous.state == change.state && previous.changedBy != change.changedBy)
    }.asReversed()
