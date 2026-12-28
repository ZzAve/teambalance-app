package com.github.zzave.teambalance.api.application

import com.github.zzave.teambalance.api.domain.model.Attendance
import com.github.zzave.teambalance.api.domain.model.AttendanceHistoryEntry
import com.github.zzave.teambalance.api.domain.model.AttendanceId
import com.github.zzave.teambalance.api.domain.model.AttendanceSetter
import com.github.zzave.teambalance.api.domain.model.AttendanceState
import com.github.zzave.teambalance.api.domain.model.EventId
import com.github.zzave.teambalance.api.domain.model.MemberId
import com.github.zzave.teambalance.api.domain.model.TeamId
import com.github.zzave.teambalance.api.domain.model.TeamMember
import com.github.zzave.teambalance.api.domain.model.UserId
import com.github.zzave.teambalance.api.domain.model.withConfirmations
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
     * Records [memberId]'s attendance for [eventId], attributed to [changedBy] (the authenticated
     * caller). Editing is trust-based within a team (ADR-0003), so the gate is membership, not
     * admin: the target [memberId] must be an active member of [teamId] — the caller's server-resolved
     * tenant. Returns null when the event is unknown.
     */
    fun setAttendance(
        teamId: TeamId,
        eventId: EventId,
        memberId: MemberId,
        state: AttendanceState,
        changedBy: MemberId,
    ): Attendance? {
        authorizationService.requireRealMember(memberId, teamId)
        requireAnswer(state)
        if (eventRepository.findById(eventId) == null) return null

        val existing = attendanceRepository.findByEventIdAndMemberId(eventId, memberId)
        return if (existing != null) {
            attendanceRepository.save(
                existing.copy(state = state, updatedAt = clock.instant(), changedBy = changedBy),
            )
        } else {
            attendanceRepository.save(
                Attendance(
                    id = AttendanceId.random(),
                    eventId = eventId,
                    memberId = memberId,
                    state = state,
                    updatedAt = clock.instant(),
                    changedBy = changedBy,
                ),
            )
        }
    }

    /**
     * Bulk Attend (ADR-0020): fills [memberId]'s *blanks* across [eventIds] in one go, attributed to
     * [changedBy]. The client names the ids it currently shows; this guard is the whole server job,
     * and it is deliberately one-directional — a row is created **iff**
     *  - the member has no response row for that event (NOT_RESPONDED is the *absence* of a row), and
     *  - the event has not started yet (`startTime >= now`).
     *
     * So it can only ever INSERT, never UPDATE: a deliberate Absent (injury, holiday) is a real row
     * and is passed over untouched, which is what makes the button safe to re-tap. Both reads are
     * batched, so the guard costs two queries regardless of how many ids arrive.
     *
     * The gate is membership, not self: editing is trust-based within a team (ADR-0003), so the
     * target may be any active member of [teamId] — but it must be one. Returns the ids actually
     * created, which is what Undo is handed back.
     */
    fun bulkAttend(
        teamId: TeamId,
        memberId: MemberId,
        eventIds: List<EventId>,
        state: AttendanceState,
        changedBy: MemberId,
    ): List<EventId> {
        authorizationService.requireRealMember(memberId, teamId)
        requireAnswer(state)
        if (eventIds.isEmpty()) return emptyList()

        val now = clock.instant()
        val answered = attendanceRepository.findByMemberIdAndEventIds(memberId, eventIds).map { it.eventId }.toSet()
        val creatable = eventRepository.findByIds(eventIds)
            .filter { !it.startTime.isBefore(now) && it.id !in answered }
            .map { it.id }

        // No empty-check needed: saveAll of nothing is nothing.
        return attendanceRepository.saveAll(
            creatable.map { eventId ->
                Attendance(
                    id = AttendanceId.random(),
                    eventId = eventId,
                    memberId = memberId,
                    state = state,
                    updatedAt = now,
                    changedBy = changedBy,
                )
            },
        ).map { it.eventId }
    }

    /**
     * Undo for [bulkAttend]: deletes [memberId]'s rows for [eventIds] that [changedBy] last wrote, returning
     * those actually deleted. An answer someone else gave after the bulk attend is therefore kept.
     * Its guard is authorship, not absence: the rows Undo must reach are precisely the ones a second POST
     * would now skip. The caller hands back only the ids [bulkAttend] reported creating, so a deliberate
     * answer is never in range; repeating it finds nothing and is therefore idempotent.
     */
    fun bulkUndo(teamId: TeamId, memberId: MemberId, eventIds: List<EventId>, changedBy: MemberId): List<EventId> {
        authorizationService.requireRealMember(memberId, teamId)
        if (eventIds.isEmpty()) return emptyList()
        return attendanceRepository.deleteByMemberIdAndEventIds(memberId, eventIds, changedBy, clock.instant())
    }

    /**
     * Clears every member's answer on [eventId], for example after its date moved. Admin-only:
     * [callerId] must be an admin of [teamId]. Substitutes stay on the event. Returns false when the
     * event is unknown.
     */
    fun resetAttendance(callerId: UserId, teamId: TeamId, eventId: EventId): Boolean {
        authorizationService.requireAdmin(callerId, teamId)
        if (eventRepository.findById(eventId) == null) return false
        attendanceRepository.deleteByEventId(eventId, authorizationService.actorId(callerId, teamId), clock.instant())
        return true
    }

    /**
     * [memberId]'s Attendance History on [eventId], newest first (ADR-0052). Any member of the team may read it.
     * Returns null when the event is unknown.
     */
    fun attendanceHistory(teamId: TeamId, eventId: EventId, memberId: MemberId): List<AttendanceHistoryEntry>? {
        authorizationService.requireRealMember(memberId, teamId)
        if (eventRepository.findById(eventId) == null) return null

        val changes = attendanceRepository.findChanges(eventId, memberId).withConfirmations()
        val setterIds = changes.map { (change, _) -> change.changedBy }.toSet()
        val members = teamMemberRepository.findMembersByIds(teamId, setterIds)
        val former = teamMemberRepository.findFormerMemberIds(teamId, setterIds - members.keys)
        return changes.map { (change, confirmation) ->
            val setter = members[change.changedBy]
                ?.let { AttendanceSetter.Member(it.memberId, it.displayName) }
                ?: if (change.changedBy in former) AttendanceSetter.FormerMember else AttendanceSetter.PlatformAdmin
            AttendanceHistoryEntry(change, setter, confirmation)
        }
    }

    // A NOT_RESPONDED row would contradict the rule that not-responded *is* the missing row, and would make
    // Bulk Attend skip the event. IllegalArgumentException is a 400 at the edge.
    private fun requireAnswer(state: AttendanceState) =
        require(state != AttendanceState.NOT_RESPONDED) { "Not responded is not an answer" }

    fun findMember(teamId: TeamId, memberId: MemberId): TeamMember? =
        teamMemberRepository.findMembersByIds(teamId, setOf(memberId)).values.firstOrNull()
}
