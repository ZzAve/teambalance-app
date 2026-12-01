package com.github.zzave.teambalance.api.infrastructure.persistence

import com.github.zzave.teambalance.api.domain.model.AttendanceState
import com.github.zzave.teambalance.api.domain.model.CalendarLink
import com.github.zzave.teambalance.api.domain.model.CalendarLinkId
import com.github.zzave.teambalance.api.domain.model.CalendarLinkLabel
import com.github.zzave.teambalance.api.domain.model.CalendarLinkOptions
import com.github.zzave.teambalance.api.domain.model.CalendarNameSuffix
import com.github.zzave.teambalance.api.domain.model.EncryptedToken
import com.github.zzave.teambalance.api.domain.model.EventTypeId
import com.github.zzave.teambalance.api.domain.model.TokenHash
import com.github.zzave.teambalance.api.domain.model.UserId
import com.github.zzave.teambalance.api.domain.port.CalendarLinkRepository
import com.github.zzave.teambalance.api.infrastructure.persistence.jooq.default_schema.Tables.CALENDAR_LINKS
import com.github.zzave.teambalance.api.infrastructure.persistence.jooq.default_schema.Tables.CALENDAR_LINK_ATTENDANCE_STATES
import com.github.zzave.teambalance.api.infrastructure.persistence.jooq.default_schema.Tables.CALENDAR_LINK_EVENT_TYPES
import com.github.zzave.teambalance.api.infrastructure.persistence.jooq.default_schema.Tables.EVENT_TYPES
import com.github.zzave.teambalance.api.infrastructure.persistence.jooq.default_schema.tables.records.CalendarLinksRecord
import org.jooq.DSLContext
import org.jooq.impl.DSL
import org.springframework.stereotype.Repository
import org.springframework.transaction.annotation.Transactional
import java.time.ZoneOffset
import java.util.UUID

@Repository
class JooqCalendarLinkRepositoryAdapter(
    private val dsl: DSLContext,
) : CalendarLinkRepository {

    @Transactional(readOnly = true)
    override fun findByUser(userId: UserId): List<CalendarLink> =
        dsl.selectFrom(CALENDAR_LINKS)
            .where(CALENDAR_LINKS.USER_ID.eq(userId.value))
            .orderBy(CALENDAR_LINKS.CREATED_AT.desc())
            .fetch()
            .withChildren()

    @Transactional(readOnly = true)
    override fun findByTokenHash(hash: TokenHash): CalendarLink? =
        dsl.selectFrom(CALENDAR_LINKS)
            .where(CALENDAR_LINKS.TOKEN_HASH.eq(hash.value))
            .fetch()
            .withChildren()
            .singleOrNull()

    @Transactional
    override fun saveWithinCap(link: CalendarLink, max: Int): Boolean {
        dsl.select(DSL.field("pg_advisory_xact_lock({0}, {1})", CALENDAR_LINK_LOCK_CLASS, link.userId.value.hashCode()))
            .fetch()
        if (dsl.fetchCount(CALENDAR_LINKS, CALENDAR_LINKS.USER_ID.eq(link.userId.value)) >= max) return false

        dsl.insertInto(CALENDAR_LINKS).set(link.toRecord()).execute()
        insertChildren(link.id.value, link.options)
        return true
    }

    @Transactional
    override fun updateOwned(
        id: CalendarLinkId,
        userId: UserId,
        label: CalendarLinkLabel?,
        options: CalendarLinkOptions,
    ): CalendarLink? {
        val stored = dsl.selectFrom(CALENDAR_LINKS)
            .where(CALENDAR_LINKS.ID.eq(id.value))
            .and(CALENDAR_LINKS.USER_ID.eq(userId.value))
            .forUpdate()
            .fetchOne() ?: return null

        dsl.update(CALENDAR_LINKS)
            .set(CALENDAR_LINKS.LABEL, label?.value)
            .set(CALENDAR_LINKS.SHOW_ATTENDANCE_PREFIX, options.showAttendancePrefix)
            .set(CALENDAR_LINKS.CALENDAR_NAME_SUFFIX, options.calendarNameSuffix?.value)
            .where(CALENDAR_LINKS.ID.eq(id.value))
            .execute()
        dsl.deleteFrom(CALENDAR_LINK_ATTENDANCE_STATES).where(CALENDAR_LINK_ATTENDANCE_STATES.LINK_ID.eq(id.value)).execute()
        dsl.deleteFrom(CALENDAR_LINK_EVENT_TYPES).where(CALENDAR_LINK_EVENT_TYPES.LINK_ID.eq(id.value)).execute()
        insertChildren(id.value, options)

        return stored.toDomain(emptyList(), emptyList()).copy(label = label, options = options)
    }

    @Transactional
    override fun deleteOwned(id: CalendarLinkId, userId: UserId): Boolean =
        dsl.deleteFrom(CALENDAR_LINKS)
            .where(CALENDAR_LINKS.ID.eq(id.value))
            .and(CALENDAR_LINKS.USER_ID.eq(userId.value))
            .execute() > 0

    private fun insertChildren(linkId: UUID, options: CalendarLinkOptions) {
        if (options.attendanceStates.isNotEmpty()) {
            dsl.batch(
                options.attendanceStates.map { state ->
                    dsl.insertInto(CALENDAR_LINK_ATTENDANCE_STATES)
                        .set(CALENDAR_LINK_ATTENDANCE_STATES.LINK_ID, linkId)
                        .set(CALENDAR_LINK_ATTENDANCE_STATES.STATE, state.toDbValue())
                },
            ).execute()
        }
        val typeIds = options.eventTypeIds.orEmpty().map { it.value }
        if (typeIds.isNotEmpty()) {
            val inserted = dsl.insertInto(CALENDAR_LINK_EVENT_TYPES)
                .columns(CALENDAR_LINK_EVENT_TYPES.LINK_ID, CALENDAR_LINK_EVENT_TYPES.EVENT_TYPE_ID)
                .select(dsl.select(DSL.inline(linkId), EVENT_TYPES.ID).from(EVENT_TYPES).where(EVENT_TYPES.UUID.`in`(typeIds)))
                .execute()
            check(inserted == typeIds.size) { "An event type of $typeIds does not exist" }
        }
    }

    private fun List<CalendarLinksRecord>.withChildren(): List<CalendarLink> {
        if (isEmpty()) return emptyList()
        val linkIds = map { it.id }
        val statesByLink = dsl.select(CALENDAR_LINK_ATTENDANCE_STATES.LINK_ID, CALENDAR_LINK_ATTENDANCE_STATES.STATE)
            .from(CALENDAR_LINK_ATTENDANCE_STATES)
            .where(CALENDAR_LINK_ATTENDANCE_STATES.LINK_ID.`in`(linkIds))
            .fetchGroups(CALENDAR_LINK_ATTENDANCE_STATES.LINK_ID, CALENDAR_LINK_ATTENDANCE_STATES.STATE)
        val typesByLink = dsl.select(CALENDAR_LINK_EVENT_TYPES.LINK_ID, EVENT_TYPES.UUID)
            .from(CALENDAR_LINK_EVENT_TYPES)
            .join(EVENT_TYPES).on(EVENT_TYPES.ID.eq(CALENDAR_LINK_EVENT_TYPES.EVENT_TYPE_ID))
            .where(CALENDAR_LINK_EVENT_TYPES.LINK_ID.`in`(linkIds))
            .fetchGroups(CALENDAR_LINK_EVENT_TYPES.LINK_ID, EVENT_TYPES.UUID)
        return map { it.toDomain(statesByLink[it.id].orEmpty(), typesByLink[it.id].orEmpty()) }
    }

    private companion object {
        // Advisory locks are database-global, so the first key namespaces this one against any other
        // use of the mechanism. Arbitrary but fixed.
        const val CALENDAR_LINK_LOCK_CLASS = 832
    }
}

private fun CalendarLink.toRecord() = CalendarLinksRecord().also {
    it.id = id.value
    it.userId = userId.value
    it.tokenHash = tokenHash.value
    it.tokenEncrypted = encryptedToken.value
    it.label = label?.value
    it.createdAt = createdAt.atOffset(ZoneOffset.UTC)
    it.expiresAt = expiresAt.atOffset(ZoneOffset.UTC)
    it.showAttendancePrefix = options.showAttendancePrefix
    it.calendarNameSuffix = options.calendarNameSuffix?.value
}

private fun CalendarLinksRecord.toDomain(attendanceStates: List<String>, eventTypeUuids: List<UUID>) = CalendarLink(
    id = CalendarLinkId(id),
    userId = UserId(userId),
    tokenHash = TokenHash(tokenHash),
    encryptedToken = EncryptedToken(tokenEncrypted),
    label = label?.let(::CalendarLinkLabel),
    createdAt = createdAt.toInstant(),
    expiresAt = expiresAt.toInstant(),
    options = CalendarLinkOptions(
        attendanceStates = attendanceStates.map(String::toAttendanceState).toSet()
            .ifEmpty { AttendanceState.entries.toSet() },
        eventTypeIds = eventTypeUuids.map(::EventTypeId).toSet().takeIf { it.isNotEmpty() },
        showAttendancePrefix = showAttendancePrefix,
        calendarNameSuffix = calendarNameSuffix?.let(::CalendarNameSuffix),
    ),
)
