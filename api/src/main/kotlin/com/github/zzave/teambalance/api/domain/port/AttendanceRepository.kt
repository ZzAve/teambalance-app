package com.github.zzave.teambalance.api.domain.port

import com.github.zzave.teambalance.api.domain.model.Attendance
import com.github.zzave.teambalance.api.domain.model.AttendanceChange
import com.github.zzave.teambalance.api.domain.model.EventId
import com.github.zzave.teambalance.api.domain.model.MemberId
import java.time.Instant

interface AttendanceRepository {
    fun findByEventId(eventId: EventId): List<Attendance>

    fun findByEventIds(eventIds: List<EventId>): List<Attendance>
    fun findByEventIdAndMemberId(eventId: EventId, memberId: MemberId): Attendance?

    fun findByMemberIdAndEventIds(memberId: MemberId, eventIds: List<EventId>): List<Attendance>
    fun save(attendance: Attendance): Attendance
    fun saveAll(attendances: List<Attendance>): List<Attendance>

    /**
     * Deletes one user's rows for [eventIds] that [changedBy] last wrote, returning the event ids actually
     * deleted. Undo's reciprocal of [saveAll]: naturally idempotent, since a repeat simply finds nothing to
     * delete, and an answer someone else gave in between is left alone.
     */
    fun deleteByMemberIdAndEventIds(memberId: MemberId, eventIds: List<EventId>, changedBy: MemberId, at: Instant): List<EventId>

    fun deleteByEventId(eventId: EventId, changedBy: MemberId, at: Instant)

    /** One Member's Attendance History on one Event, oldest first. */
    fun findChanges(eventId: EventId, memberId: MemberId): List<AttendanceChange>
}
