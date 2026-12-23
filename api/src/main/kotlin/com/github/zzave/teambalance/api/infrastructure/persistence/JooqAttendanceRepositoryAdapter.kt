package com.github.zzave.teambalance.api.infrastructure.persistence

import com.github.zzave.teambalance.api.domain.exception.EventNotFoundException
import com.github.zzave.teambalance.api.domain.model.Attendance
import com.github.zzave.teambalance.api.domain.model.AttendanceChange
import com.github.zzave.teambalance.api.domain.model.AttendanceId
import com.github.zzave.teambalance.api.domain.model.AttendanceState
import com.github.zzave.teambalance.api.domain.model.EventId
import com.github.zzave.teambalance.api.domain.model.MemberId
import com.github.zzave.teambalance.api.domain.port.AttendanceRepository
import com.github.zzave.teambalance.api.infrastructure.persistence.jooq.default_schema.Tables.ATTENDANCES
import com.github.zzave.teambalance.api.infrastructure.persistence.jooq.default_schema.Tables.ATTENDANCE_CHANGES
import com.github.zzave.teambalance.api.infrastructure.persistence.jooq.default_schema.Tables.EVENTS
import org.jooq.DSLContext
import org.jooq.Record
import org.jooq.impl.DSL
import org.springframework.stereotype.Repository
import org.springframework.transaction.annotation.Transactional
import java.time.Instant
import java.time.OffsetDateTime
import java.time.ZoneOffset
import java.util.UUID

/**
 * One call to a port method is one transaction (ADR-0018). The event is referenced by its uuid and
 * resolved to `events.id` inside the SQL, so no write reads the event table in a separate round trip.
 */
// One adapter writes both the answer and its history (ADR-0052), which takes it past the default limit.
@Suppress("TooManyFunctions")
@Repository
class JooqAttendanceRepositoryAdapter(
    private val dsl: DSLContext,
) : AttendanceRepository {

    override fun findByEventId(eventId: EventId): List<Attendance> =
        selectAttendances().where(EVENTS.UUID.eq(eventId.value)).fetch { it.toAttendance() }

    override fun findByEventIds(eventIds: List<EventId>): List<Attendance> =
        if (eventIds.isEmpty()) emptyList()
        else selectAttendances().where(EVENTS.UUID.`in`(eventIds.map { it.value })).fetch { it.toAttendance() }

    override fun findByEventIdAndMemberId(eventId: EventId, memberId: MemberId): Attendance? =
        selectAttendances()
            .where(EVENTS.UUID.eq(eventId.value))
            .and(ATTENDANCES.MEMBER_ID.eq(memberId.value))
            .fetchOne { it.toAttendance() }

    override fun findByMemberIdAndEventIds(memberId: MemberId, eventIds: List<EventId>): List<Attendance> =
        if (eventIds.isEmpty()) emptyList()
        else selectAttendances()
            .where(ATTENDANCES.MEMBER_ID.eq(memberId.value))
            .and(EVENTS.UUID.`in`(eventIds.map { it.value }))
            .fetch { it.toAttendance() }

    // Upsert on (event, member): concurrent first responses each carry their own new uuid, and all but
    // the first must update the stored row instead of failing the unique constraint. Only the
    // response itself is rewritten, so the stored row keeps its identity and the returned attendance
    // is the persisted one. The update only runs when state or setter differ (ADR-0052): Postgres checks
    // that against the locked row, so concurrent writers cannot record the same change twice.
    @Transactional
    override fun save(attendance: Attendance): Attendance {
        val stored = insertForEvent(attendance)
            .onConflict(ATTENDANCES.EVENT_ID, ATTENDANCES.MEMBER_ID)
            .doUpdate()
            .set(ATTENDANCES.STATE, DSL.excluded(ATTENDANCES.STATE))
            .set(ATTENDANCES.UPDATED_AT, DSL.excluded(ATTENDANCES.UPDATED_AT))
            .set(ATTENDANCES.CHANGED_BY_MEMBER_ID, DSL.excluded(ATTENDANCES.CHANGED_BY_MEMBER_ID))
            .where(
                ATTENDANCES.STATE.isDistinctFrom(DSL.excluded(ATTENDANCES.STATE))
                    .or(ATTENDANCES.CHANGED_BY_MEMBER_ID.isDistinctFrom(DSL.excluded(ATTENDANCES.CHANGED_BY_MEMBER_ID))),
            )
            .returning(
                ATTENDANCES.UUID,
                ATTENDANCES.EVENT_ID,
                ATTENDANCES.STATE,
                ATTENDANCES.UPDATED_AT,
                ATTENDANCES.CHANGED_BY_MEMBER_ID,
            )
            .fetchOne()
            // No row: nothing changed, or the event is unknown.
            ?: return findByEventIdAndMemberId(attendance.eventId, attendance.memberId)
                ?: throw EventNotFoundException(attendance.eventId)
        insertChange(
            stored.eventId,
            attendance.memberId.value,
            stored.state,
            stored.changedByMemberId,
            stored.updatedAt,
        )
        return attendance.copy(
            id = AttendanceId(stored.uuid),
            state = stored.state.toAttendanceState(),
            updatedAt = stored.updatedAt.toInstant(),
            changedBy = MemberId(stored.changedByMemberId),
        )
    }

    // Each row resolves its own event: a batch may span events (Bulk Attend, ADR-0020). Insert-only;
    // a row that already exists fails the batch on the uuid or (event, user) unique constraint.
    @Transactional
    override fun saveAll(attendances: List<Attendance>): List<Attendance> {
        attendances.forEach {
            val stored = insertForEvent(it).returning(ATTENDANCES.EVENT_ID).fetchOne()
                ?: throw EventNotFoundException(it.eventId)
            insertChange(
                stored.eventId,
                it.memberId.value,
                it.state.toDbValue(),
                it.changedBy.value,
                it.updatedAt.atOffset(ZoneOffset.UTC),
            )
        }
        return attendances
    }

    // Returns exactly the rows deleted: a repeat finds nothing, so Undo is idempotent. Only rows [changedBy]
    // still owns are deleted, so an answer someone else gave after the bulk attend survives the Undo.
    @Transactional
    override fun deleteByMemberIdAndEventIds(
        memberId: MemberId,
        eventIds: List<EventId>,
        changedBy: MemberId,
        at: Instant,
    ): List<EventId> {
        if (eventIds.isEmpty()) return emptyList()
        val deleted = dsl.deleteFrom(ATTENDANCES)
            .using(EVENTS)
            .where(ATTENDANCES.EVENT_ID.eq(EVENTS.ID))
            .and(ATTENDANCES.MEMBER_ID.eq(memberId.value))
            .and(ATTENDANCES.CHANGED_BY_MEMBER_ID.eq(changedBy.value))
            .and(EVENTS.UUID.`in`(eventIds.map { it.value }))
            .returningResult(EVENTS.UUID, ATTENDANCES.EVENT_ID, ATTENDANCES.STATE)
            .fetch()
        deleted.forEach { recordCleared(it.value2(), memberId.value, it.value3(), changedBy, at) }
        return deleted.map { EventId(it.value1()) }
    }

    @Transactional
    override fun deleteByEventId(eventId: EventId, changedBy: MemberId, at: Instant) {
        dsl.deleteFrom(ATTENDANCES)
            .using(EVENTS)
            .where(ATTENDANCES.EVENT_ID.eq(EVENTS.ID))
            .and(EVENTS.UUID.eq(eventId.value))
            .returningResult(ATTENDANCES.EVENT_ID, ATTENDANCES.MEMBER_ID, ATTENDANCES.STATE)
            .fetch()
            .forEach { recordCleared(it.value1(), it.value2(), it.value3(), changedBy, at) }
    }

    override fun findChanges(eventId: EventId, memberId: MemberId): List<AttendanceChange> =
        dsl.select(ATTENDANCE_CHANGES.STATE, ATTENDANCE_CHANGES.CHANGED_BY_MEMBER_ID, ATTENDANCE_CHANGES.CHANGED_AT)
            .from(ATTENDANCE_CHANGES)
            .join(EVENTS).on(ATTENDANCE_CHANGES.EVENT_ID.eq(EVENTS.ID))
            .where(EVENTS.UUID.eq(eventId.value))
            .and(ATTENDANCE_CHANGES.MEMBER_ID.eq(memberId.value))
            // By id, assigned under the row lock. changed_at is read before it, so concurrent writes can disagree.
            .orderBy(ATTENDANCE_CHANGES.ID)
            .fetch { (state, changedBy, changedAt) ->
                AttendanceChange(state.toAttendanceState(), MemberId(changedBy), changedAt.toInstant())
            }

    // A deleted answer reads as Not Responded. A stored NOT_RESPONDED row already did, so it changes nothing.
    private fun recordCleared(eventId: Long, memberId: UUID, previous: String, changedBy: MemberId, at: Instant) {
        if (previous.toAttendanceState() == AttendanceState.NOT_RESPONDED) return
        insertChange(
            eventId,
            memberId,
            AttendanceState.NOT_RESPONDED.toDbValue(),
            changedBy.value,
            at.atOffset(ZoneOffset.UTC),
        )
    }

    private fun insertChange(eventId: Long, memberId: UUID, state: String, changedBy: UUID, at: OffsetDateTime) {
        dsl.insertInto(ATTENDANCE_CHANGES)
            .set(ATTENDANCE_CHANGES.EVENT_ID, eventId)
            .set(ATTENDANCE_CHANGES.MEMBER_ID, memberId)
            .set(ATTENDANCE_CHANGES.STATE, state)
            .set(ATTENDANCE_CHANGES.CHANGED_BY_MEMBER_ID, changedBy)
            .set(ATTENDANCE_CHANGES.CHANGED_AT, at)
            .execute()
    }

    private fun selectAttendances() =
        dsl.select(
            ATTENDANCES.UUID,
            EVENTS.UUID,
            ATTENDANCES.MEMBER_ID,
            ATTENDANCES.STATE,
            ATTENDANCES.UPDATED_AT,
            ATTENDANCES.CHANGED_BY_MEMBER_ID,
        ).from(ATTENDANCES).join(EVENTS).on(ATTENDANCES.EVENT_ID.eq(EVENTS.ID))

    private fun insertForEvent(attendance: Attendance) =
        dsl.insertInto(
            ATTENDANCES,
            ATTENDANCES.UUID,
            ATTENDANCES.EVENT_ID,
            ATTENDANCES.MEMBER_ID,
            ATTENDANCES.STATE,
            ATTENDANCES.UPDATED_AT,
            ATTENDANCES.CHANGED_BY_MEMBER_ID,
        ).select(
            DSL.select(
                DSL.`val`(attendance.id.value),
                EVENTS.ID,
                DSL.`val`(attendance.memberId.value),
                DSL.`val`(attendance.state.toDbValue()),
                DSL.`val`(attendance.updatedAt.atOffset(ZoneOffset.UTC)),
                DSL.`val`(attendance.changedBy.value),
            ).from(EVENTS).where(EVENTS.UUID.eq(attendance.eventId.value)),
        )
}

private fun Record.toAttendance() = Attendance(
    id = AttendanceId(get(ATTENDANCES.UUID)),
    eventId = EventId(get(EVENTS.UUID)),
    memberId = MemberId(get(ATTENDANCES.MEMBER_ID)),
    state = get(ATTENDANCES.STATE).toAttendanceState(),
    updatedAt = get(ATTENDANCES.UPDATED_AT).toInstant(),
    changedBy = MemberId(get(ATTENDANCES.CHANGED_BY_MEMBER_ID)),
)
