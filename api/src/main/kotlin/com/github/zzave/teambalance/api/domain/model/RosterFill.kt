package com.github.zzave.teambalance.api.domain.model

/**
 * What an event's roster looks like right now: its effective requirement joined with who is actually
 * attending. The server owns this arithmetic so there is exactly one tested place where "2 of 3
 * setters" becomes a status; the client maps the numbers to chip text, colour and pips and does no
 * counting of its own.
 */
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

        /**
         * Joins [requirement] with [attendingByPosition] — attending members counted per position id,
         * with unpositioned attendees under the null key. Only attending members fill slots; maybe,
         * absent and no-response deliberately do not.
         *
         * [positions] is the team's live vocabulary, in the order it should render, and it is also the
         * filter: a target naming a position that no longer exists simply has no row to appear in, so
         * a stale target cannot surface as a slot nobody can fill.
         *
         * Rows are the positions that have a target OR at least one attendee. An untargeted, empty
         * position is omitted rather than rendered as `0/—`, which is what keeps the panel from
         * becoming a wall of zeroes on a team with a long vocabulary.
         *
         * Attending Substitutes are already inside [attendingByPosition], so they fill spots like
         * anyone else; [substituteAttending] only says how many of them there are.
         */
        fun of(
            requirement: RosterRequirement,
            attendingByPosition: Map<PositionId?, Int>,
            positions: List<Position>,
            substituteAttending: Int,
        ): RosterFill {
            val totalAttending = attendingByPosition.values.sum()
            val unassigned = attendingByPosition[null] ?: 0

            if (!requirement.trackRoster) {
                // Tracking off draws no playing/staff line: there is no target for staff to be
                // excluded from, so splitting the headcount would invent a distinction a social
                // never made.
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

            // A headcount is a target for players (#281). Staff are whoever holds a position the
            // team marked STAFF; everyone else counts, unpositioned attendees included — "no position
            // set" is not "not a player", and the likeliest answer for an unknown position is that
            // they play. An attendee at a position outside the vocabulary counts for the same reason.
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

        /**
         * The layered, position-priority status. Position targets win whenever there are any: a
         * lineup that is short of a setter is short of a setter regardless of how many people are
         * coming in total, and merging the two axes into one number would hide exactly that. A
         * headcount set alongside them still shows in the panel as a secondary "X/Y going"; it just
         * does not decide the chip.
         *
         * A target on a STAFF position is still a target and still
         * drives the position axis: an admin who explicitly asked for a Trainer gets a Trainer row
         * that behaves like any other.
         */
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
