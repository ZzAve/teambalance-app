package com.github.zzave.teambalance.api.domain.model

import java.time.Instant
import java.util.UUID

@JvmInline
value class SubstituteId(val value: UUID) {
    override fun toString(): String = value.toString()
}

data class Substitute(
    val id: SubstituteId,
    val name: DisplayName,
    val positionId: PositionId?,
    val position: PositionLabel?,
    val shirtNumber: ShirtNumber? = null,
)

data class SubstituteAttendance(
    val substitute: Substitute,
    val state: AttendanceState,
    val changedBy: UserId,
    val updatedAt: Instant,
) {
    init {
        require(state != AttendanceState.NOT_RESPONDED) { "A substitute is never Not Responded" }
    }
}
