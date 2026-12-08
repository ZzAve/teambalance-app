package com.github.zzave.teambalance.api.domain.model

import java.time.Instant

val UNASSIGNED = PositionLabel("Unassigned")

data class MemberAttendance(
    val member: TeamMember,
    val state: AttendanceState,
    val responseId: AttendanceId?,
    val changedBy: MemberId?,
    val updatedAt: Instant?,
)

class EventAttendance private constructor(
    val entries: List<MemberAttendance>,
    /** The Substitutes added to this Event (ADR-0033). Kept apart from [entries], so no Member fold sees them. */
    val substitutes: List<SubstituteAttendance>,
) {
    fun summary(): Map<AttendanceState, Int> =
        AttendanceState.entries.associateWith { state -> entries.count { it.state == state } }

    fun stateOf(memberId: MemberId?): AttendanceState =
        entries.firstOrNull { it.member.memberId == memberId }?.state ?: AttendanceState.NOT_RESPONDED

    fun attendingRoleBreakdown(): List<Pair<PositionLabel, Int>> =
        entries
            .filter { it.state == AttendanceState.ATTENDING }
            .groupBy { it.member.position ?: UNASSIGNED }
            .map { (position, grouped) -> position to grouped.size }
            .sortedWith(compareByDescending<Pair<PositionLabel, Int>> { it.second }.thenBy { it.first.value })

    /**
     * The id-keyed sibling of [attendingRoleBreakdown], which groups by label for display. Roster
     * fill joins by id so a renamed position keeps its targets (a label is display text; the id is
     * the identity), and so two positions could never collide on a shared label.
     *
     * Only ATTENDING counts: maybe, absent and no-response do not fill a slot. That rule is the whole
     * point of the fold and lives here, next to the other attendance folds. An attending Substitute
     * fills a spot exactly like an attending Member (ADR-0033).
     */
    fun attendingByPositionId(): Map<PositionId?, Int> =
        (
            entries.filter { it.state == AttendanceState.ATTENDING }.map { it.member.positionId } +
                substitutes.filter { it.state == AttendanceState.ATTENDING }.map { it.substitute.positionId }
            )
            .groupingBy { it }
            .eachCount()

    fun attendingSubstitutes(): Int = substitutes.count { it.state == AttendanceState.ATTENDING }

    companion object {
        fun resolve(
            members: List<TeamMember>,
            responses: List<Attendance>,
            substitutes: List<SubstituteAttendance> = emptyList(),
        ): EventAttendance {
            val responseByUser = responses.associateBy { it.memberId }
            return EventAttendance(
                members.map { member ->
                    val response = responseByUser[member.memberId]
                    MemberAttendance(
                        member = member,
                        state = response?.state ?: AttendanceState.NOT_RESPONDED,
                        responseId = response?.id,
                        changedBy = response?.changedBy,
                        updatedAt = response?.updatedAt,
                    )
                },
                substitutes,
            )
        }
    }
}
