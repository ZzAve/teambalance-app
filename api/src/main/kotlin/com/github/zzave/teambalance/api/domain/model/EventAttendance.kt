package com.github.zzave.teambalance.api.domain.model

import java.time.Instant

val UNASSIGNED = PositionLabel("Unassigned")

data class MemberAttendance(
    val member: TeamMember,
    val state: AttendanceState,
    val responseId: AttendanceId?,
    val changedBy: UserId?,
    val updatedAt: Instant?,
)

class EventAttendance private constructor(
    val entries: List<MemberAttendance>,
    val substitutes: List<SubstituteAttendance>,
) {
    fun summary(): Map<AttendanceState, Int> =
        AttendanceState.entries.associateWith { state -> entries.count { it.state == state } }

    fun stateOf(userId: UserId): AttendanceState =
        entries.firstOrNull { it.member.userId == userId }?.state ?: AttendanceState.NOT_RESPONDED

    fun attendingRoleBreakdown(): List<Pair<PositionLabel, Int>> =
        entries
            .filter { it.state == AttendanceState.ATTENDING }
            .groupBy { it.member.position ?: UNASSIGNED }
            .map { (position, grouped) -> position to grouped.size }
            .sortedWith(compareByDescending<Pair<PositionLabel, Int>> { it.second }.thenBy { it.first.value })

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
            val responseByUser = responses.associateBy { it.userId }
            return EventAttendance(
                members.map { member ->
                    val response = responseByUser[member.userId]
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
