package com.github.zzave.teambalance.api.application

import com.github.zzave.teambalance.api.domain.model.Attendance
import com.github.zzave.teambalance.api.domain.model.AttendanceId
import com.github.zzave.teambalance.api.domain.model.AttendanceState
import com.github.zzave.teambalance.api.domain.model.EventId
import com.github.zzave.teambalance.api.domain.model.TeamId
import com.github.zzave.teambalance.api.domain.model.TeamMember
import com.github.zzave.teambalance.api.domain.model.UserId
import com.github.zzave.teambalance.api.domain.port.AttendanceRepository
import com.github.zzave.teambalance.api.domain.port.EventRepository
import com.github.zzave.teambalance.api.domain.port.TeamMemberRepository
import java.time.Clock
import java.util.UUID

class AttendanceService(
    private val attendanceRepository: AttendanceRepository,
    private val eventRepository: EventRepository,
    private val teamMemberRepository: TeamMemberRepository,
    private val authorizationService: AuthorizationService,
    private val clock: Clock,
) {
    /**
     * Records [userId]'s attendance for [eventId], attributed to [changedBy] (the authenticated
     * caller). The target [userId] must be an active member of [teamId]. Returns null when the event is unknown.
     */
    fun setAttendance(
        teamId: TeamId,
        eventId: EventId,
        userId: UserId,
        state: AttendanceState,
        changedBy: UserId,
    ): Attendance? {
        authorizationService.requireMember(userId, teamId)
        if (eventRepository.findById(eventId) == null) return null

        val existing = attendanceRepository.findByEventIdAndUserId(eventId, userId)
        return if (existing != null) {
            attendanceRepository.save(
                existing.copy(state = state, updatedAt = clock.instant(), changedBy = changedBy),
            )
        } else {
            attendanceRepository.save(
                Attendance(
                    id = AttendanceId.random(),
                    eventId = eventId,
                    userId = userId,
                    state = state,
                    updatedAt = clock.instant(),
                    changedBy = changedBy,
                ),
            )
        }
    }

    /**
     * Bulk Attend (ADR-0020): fills [userId]'s *blanks* across [eventIds], attributed to [changedBy].
     * A row is created **iff**
     *  - the member has no response row for that event (NOT_RESPONDED is the *absence* of a row), and
     *  - the event has not started yet (`startTime >= now`).
     *
     * The target may be any active member of [teamId]. Returns the ids actually created, which is what
     * Undo is handed back.
     */
    fun bulkAttend(
        teamId: TeamId,
        userId: UserId,
        eventIds: List<EventId>,
        state: AttendanceState,
        changedBy: UserId,
    ): List<EventId> {
        authorizationService.requireMember(userId, teamId)
        if (eventIds.isEmpty() || state == AttendanceState.NOT_RESPONDED) return emptyList()

        val now = clock.instant()
        val answered = attendanceRepository.findByUserIdAndEventIds(userId, eventIds).map { it.eventId }.toSet()
        val creatable = eventRepository.findByIds(eventIds)
            .filter { !it.startTime.isBefore(now) && it.id !in answered }
            .map { it.id }

        return attendanceRepository.saveAll(
            creatable.map { eventId ->
                Attendance(
                    id = AttendanceId.random(),
                    eventId = eventId,
                    userId = userId,
                    state = state,
                    updatedAt = now,
                    changedBy = changedBy,
                )
            },
        ).map { it.eventId }
    }

    /**
     * Undo for [bulkAttend]: deletes [userId]'s rows for [eventIds], returning those actually deleted.
     */
    fun bulkUndo(teamId: TeamId, userId: UserId, eventIds: List<EventId>): List<EventId> {
        authorizationService.requireMember(userId, teamId)
        if (eventIds.isEmpty()) return emptyList()
        return attendanceRepository.deleteByUserIdAndEventIds(userId, eventIds)
    }

    /**
     * Clears every member's answer on [eventId], for example after its date moved. Admin-only:
     * [callerId] must be an admin of [teamId]. Substitutes stay on the event. Returns false when the
     * event is unknown.
     */
    fun resetAttendance(callerId: UserId, teamId: TeamId, eventId: EventId): Boolean {
        authorizationService.requireAdmin(callerId, teamId)
        if (eventRepository.findById(eventId) == null) return false
        attendanceRepository.deleteByEventId(eventId)
        return true
    }

    fun findMember(teamId: TeamId, userId: UserId): TeamMember? =
        teamMemberRepository.findMembersByUserIds(teamId, setOf(userId)).values.firstOrNull()
}
