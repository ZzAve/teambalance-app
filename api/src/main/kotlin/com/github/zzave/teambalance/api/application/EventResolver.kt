package com.github.zzave.teambalance.api.application

import com.github.zzave.teambalance.api.domain.model.Event
import com.github.zzave.teambalance.api.domain.model.EventAttendance
import com.github.zzave.teambalance.api.domain.model.Position
import com.github.zzave.teambalance.api.domain.model.RosterFill
import com.github.zzave.teambalance.api.domain.model.TeamId
import com.github.zzave.teambalance.api.domain.port.AttendanceRepository
import com.github.zzave.teambalance.api.domain.port.PositionRepository
import com.github.zzave.teambalance.api.domain.port.SubstituteRepository
import com.github.zzave.teambalance.api.domain.port.TeamMemberRepository

data class ResolvedEvent(
    val event: Event,
    val attendance: EventAttendance,
    val roster: RosterFill,
)

class EventResolver(
    private val attendanceRepository: AttendanceRepository,
    private val substituteRepository: SubstituteRepository,
    private val teamMemberRepository: TeamMemberRepository,
    private val positionRepository: PositionRepository,
) {
    fun resolve(teamId: TeamId, event: Event): ResolvedEvent {
        val members = teamMemberRepository.findByTeamId(teamId)
        val attendance = EventAttendance.resolve(
            members,
            attendanceRepository.findByEventId(event.id),
            substituteRepository.findAttendanceByEventIds(listOf(event.id))[event.id].orEmpty(),
        )
        return resolved(event, attendance, positionRepository.list())
    }

    fun resolveAll(teamId: TeamId, events: List<Event>): List<ResolvedEvent> {
        val members = teamMemberRepository.findByTeamId(teamId)
        val eventIds = events.map { it.id }
        val responsesByEvent = attendanceRepository.findByEventIds(eventIds).groupBy { it.eventId }
        val substitutesByEvent = substituteRepository.findAttendanceByEventIds(eventIds)
        val positions = positionRepository.list()
        return events.map { event ->
            val attendance = EventAttendance.resolve(
                members,
                responsesByEvent[event.id].orEmpty(),
                substitutesByEvent[event.id].orEmpty(),
            )
            resolved(event, attendance, positions)
        }
    }

    private fun resolved(event: Event, attendance: EventAttendance, positions: List<Position>) =
        ResolvedEvent(
            event = event,
            attendance = attendance,
            roster = RosterFill.of(
                event.effectiveRosterRequirement,
                attendance.attendingByPositionId(),
                positions,
                attendance.attendingSubstitutes(),
            ),
        )
}
