package com.github.zzave.teambalance.api.domain.model

import java.time.Instant
import java.util.UUID

@JvmInline
/**
 * The identity of a [Substitute]. Same shape and the same edges-only conversion as [EventId], which
 * documents the pattern. Like [PositionId], it has no `random()`: the persistence adapter generates it
 * when the row is created.
 */
value class SubstituteId(val value: UUID) {
    override fun toString(): String = value.toString()
}

data class Substitute(
    val id: SubstituteId,
    val name: DisplayName,
    val positionId: PositionId?,
    val position: PositionLabel?,
    // Unique among Substitutes only; may equal a Member's (ADR-0038).
    val shirtNumber: ShirtNumber? = null,
)

/**
 * A [Substitute]'s state on one Event. The row exists only once a Member has added them, so a
 * Substitute is never Not Responded: that state means "expected to answer and has not", which a
 * Substitute never is.
 */
data class SubstituteAttendance(
    val substitute: Substitute,
    val state: AttendanceState,
    val changedBy: MemberId,
    val updatedAt: Instant,
) {
    init {
        require(state != AttendanceState.NOT_RESPONDED) { "A substitute is never Not Responded" }
    }
}
