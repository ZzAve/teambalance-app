package com.github.zzave.teambalance.api.domain.model

enum class RosterState {
    OFF,

    TALLY_ONLY,

    HEADCOUNT_SHORT,

    HEADCOUNT_FULL,

    LINEUP_SET,

    SPOTS_OPEN,

    CRITICAL,
}

@JvmInline
value class AttendingCount(val value: Int) {
    init {
        require(value >= 0) { "An attending count cannot be negative, was $value" }
    }

    override fun toString(): String = value.toString()
}

@JvmInline
value class OpenSlots(val value: Int) {
    init {
        require(value >= 0) { "Open slots cannot be negative, was $value" }
    }

    override fun toString(): String = value.toString()
}

data class RosterPositionFill(
    val position: Position,
    val required: PositionSlots?,
    val attending: AttendingCount,
) {
    val openSlots: OpenSlots get() = OpenSlots(((required?.value ?: 0) - attending.value).coerceAtLeast(0))

    val surplus: Int get() = if (required == null) 0 else (attending.value - required.value).coerceAtLeast(0)

    val isEmptyAndRequired: Boolean get() = required != null && attending.value == 0
}

data class RosterFill(
    val trackRoster: Boolean,
    val totalTarget: HeadcountTarget?,
    val totalAttending: AttendingCount,
    val playingAttending: AttendingCount,
    val staffAttending: AttendingCount,
    val substituteAttending: AttendingCount,
    val positions: List<RosterPositionFill>,
    val unassignedAttending: AttendingCount,
    val openSlots: OpenSlots,
    val state: RosterState,
) {
    companion object {

        fun of(
            requirement: RosterRequirement,
            attendingByPosition: Map<PositionId?, Int>,
            positions: List<Position>,
            substituteAttending: Int,
        ): RosterFill {
            val totalAttending = attendingByPosition.values.sum()
            val unassigned = attendingByPosition[null] ?: 0

            if (!requirement.trackRoster) {
                return RosterFill(
                    trackRoster = false,
                    totalTarget = null,
                    totalAttending = AttendingCount(totalAttending),
                    playingAttending = AttendingCount(totalAttending),
                    staffAttending = AttendingCount(0),
                    substituteAttending = AttendingCount(substituteAttending),
                    positions = emptyList(),
                    unassignedAttending = AttendingCount(unassigned),
                    openSlots = OpenSlots(0),
                    state = RosterState.OFF,
                )
            }

            val rows = positions
                .map {
                    RosterPositionFill(
                        position = it,
                        required = requirement.targetFor(it.id),
                        attending = AttendingCount(attendingByPosition[it.id] ?: 0),
                    )
                }
                .filter { it.required != null || it.attending.value > 0 }

            val staffAttending = positions
                .filter { it.kind == PositionKind.STAFF }
                .sumOf { attendingByPosition[it.id] ?: 0 }
            val playingAttending = totalAttending - staffAttending

            val targeted = rows.filter { it.required != null }
            val openSlots = if (targeted.isEmpty()) {
                headcountShortfall(requirement.totalTarget, playingAttending)
            } else {
                targeted.sumOf { it.openSlots.value }
            }

            return RosterFill(
                trackRoster = true,
                totalTarget = requirement.totalTarget,
                totalAttending = AttendingCount(totalAttending),
                playingAttending = AttendingCount(playingAttending),
                staffAttending = AttendingCount(staffAttending),
                substituteAttending = AttendingCount(substituteAttending),
                positions = rows,
                unassignedAttending = AttendingCount(unassigned),
                openSlots = OpenSlots(openSlots),
                state = stateOf(targeted, requirement.totalTarget, playingAttending),
            )
        }

        private fun stateOf(
            targeted: List<RosterPositionFill>,
            totalTarget: HeadcountTarget?,
            playingAttending: Int,
        ): RosterState = when {
            targeted.any { it.isEmptyAndRequired } -> RosterState.CRITICAL
            targeted.any { it.openSlots.value > 0 } -> RosterState.SPOTS_OPEN
            targeted.isNotEmpty() -> RosterState.LINEUP_SET
            totalTarget == null -> RosterState.TALLY_ONLY
            headcountShortfall(totalTarget, playingAttending) > 0 -> RosterState.HEADCOUNT_SHORT
            else -> RosterState.HEADCOUNT_FULL
        }

        private fun headcountShortfall(totalTarget: HeadcountTarget?, playingAttending: Int): Int =
            ((totalTarget?.value ?: 0) - playingAttending).coerceAtLeast(0)
    }
}
