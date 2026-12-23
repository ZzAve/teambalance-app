package com.github.zzave.teambalance.api.application

import com.github.zzave.teambalance.api.domain.exception.EventTypeArchivedException
import com.github.zzave.teambalance.api.domain.exception.NotTeamAdminException
import com.github.zzave.teambalance.api.domain.model.DisplayName
import com.github.zzave.teambalance.api.domain.model.MemberId
import com.github.zzave.teambalance.api.domain.model.Event
import com.github.zzave.teambalance.api.domain.model.EventSeriesScope
import com.github.zzave.teambalance.api.domain.model.EventTitle
import com.github.zzave.teambalance.api.domain.model.EventType
import com.github.zzave.teambalance.api.domain.model.EventTypeId
import com.github.zzave.teambalance.api.domain.model.Position
import com.github.zzave.teambalance.api.domain.model.EventTypeName
import com.github.zzave.teambalance.api.domain.model.HexColor
import com.github.zzave.teambalance.api.domain.model.PositionId
import com.github.zzave.teambalance.api.domain.model.RosterRequirement
import com.github.zzave.teambalance.api.domain.model.PositionKind
import com.github.zzave.teambalance.api.domain.model.PositionLabel
import com.github.zzave.teambalance.api.domain.model.Recurrence
import com.github.zzave.teambalance.api.domain.model.RecurrenceFrequency
import com.github.zzave.teambalance.api.domain.model.Role
import com.github.zzave.teambalance.api.domain.model.Season
import com.github.zzave.teambalance.api.domain.model.TeamId
import com.github.zzave.teambalance.api.domain.model.TenantRouting
import com.github.zzave.teambalance.api.domain.model.TeamMember
import com.github.zzave.teambalance.api.domain.model.UserId
import com.github.zzave.teambalance.api.domain.port.EventRepository
import com.github.zzave.teambalance.api.domain.port.EventTypeRepository
import com.github.zzave.teambalance.api.domain.port.PositionRepository
import com.github.zzave.teambalance.api.domain.port.SeasonRepository
import com.github.zzave.teambalance.api.domain.port.TeamMemberRepository
import ch.qos.logback.classic.Level
import ch.qos.logback.classic.Logger
import ch.qos.logback.classic.spi.ILoggingEvent
import ch.qos.logback.core.read.ListAppender
import io.kotest.assertions.throwables.shouldThrow
import io.kotest.core.spec.style.FunSpec
import io.kotest.matchers.collections.shouldContainExactly
import io.kotest.matchers.shouldBe
import io.kotest.matchers.string.shouldContain
import org.slf4j.LoggerFactory
import java.time.Clock
import java.time.DayOfWeek
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneOffset
import com.github.zzave.teambalance.api.domain.model.EventId
import com.github.zzave.teambalance.api.domain.model.ShirtNumber
import java.util.UUID

// The write use cases are admin-guarded in the service now (uniform write-authorization seam), so a
// non-admin caller must be rejected *before* any repository work — these fakes therefore fail loudly
// if touched, proving the guard short-circuits rather than the call merely erroring downstream.
private class ExplodingEventRepo : EventRepository {
    override fun findById(id: EventId): Event? = error("repository must not be reached for an unauthorized caller")
    override fun findByIds(ids: List<EventId>): List<Event> = error("unused")
    override fun findUpcoming(since: Instant): List<Event> = error("unused")
    override fun findMostRecent(limit: Int): List<Event> = error("unused")
    override fun findByRecurringGroup(group: UUID): List<Event> = error("unused")
    override fun save(event: Event): Event = error("unused")
    override fun saveAll(events: List<Event>): List<Event> = error("unused")
    override fun updateAll(events: List<Event>) = error("unused")
    override fun deleteById(id: EventId) = error("unused")
    override fun deleteAllById(ids: List<EventId>) = error("unused")
    override fun countTargetsForPosition(positionId: PositionId): Int = error("unused")
}

private class ExplodingEventTypeRepo : EventTypeRepository {
    override fun findAll(): List<EventType> = error("unused")
    override fun findById(id: EventTypeId): EventType? = error("repository must not be reached for an unauthorized caller")
    override fun countTargetsForPosition(positionId: PositionId): Int = error("unused")
    override fun create(name: EventTypeName, color: HexColor?, rosterDefault: RosterRequirement): EventType =
        error("unused")
    override fun update(
        id: EventTypeId,
        name: EventTypeName,
        color: HexColor?,
        rosterDefault: RosterRequirement,
    ): EventType = error("unused")
    override fun archive(id: EventTypeId, migrateEventsTo: EventTypeId?): EventType = error("unused")
    override fun unarchive(id: EventTypeId): EventType = error("unused")
}

private class ExplodingPositionRepo : PositionRepository {
    override fun list(): List<Position> = error("unused")
    override fun create(label: PositionLabel): Position = error("unused")
    override fun rename(id: PositionId, label: PositionLabel): Position = error("unused")
    override fun setKind(id: PositionId, kind: PositionKind): Position = error("unused")
    override fun delete(id: PositionId) = error("unused")
    override fun findById(id: PositionId): Position? = error("unused")
    override fun exists(positionId: PositionId): Boolean = error("unused")
}

private class ExplodingSeasonRepo : SeasonRepository {
    override fun get() = error("unused")
    override fun save(season: com.github.zzave.teambalance.api.domain.model.Season) = error("unused")
}

private class EventFakeMemberRepo(private val admins: Set<UserId>) : TeamMemberRepository {
    override fun findRole(teamId: TeamId, userId: UserId): Role = if (userId in admins) Role.ADMIN else Role.USER
    override fun findByTeamId(teamId: TeamId): List<TeamMember> = emptyList()
    override fun findDisplayName(teamId: TeamId, memberId: MemberId): DisplayName? = null
    override fun findMembersByIds(teamId: TeamId, memberIds: Set<MemberId>): Map<MemberId, TeamMember> = emptyMap()
    override fun findFormerMemberIds(teamId: TeamId, memberIds: Set<MemberId>): Set<MemberId> = emptySet()
    override fun findRoleOfMember(teamId: TeamId, memberId: MemberId): Role? = null
    override fun findMemberId(teamId: TeamId, userId: UserId): MemberId? = null
    override fun findTenantRouting(teamId: TeamId, userId: UserId): TenantRouting? = null
    override fun findSoleTenantRouting(userId: UserId): TenantRouting? = null
    override fun addMember(teamId: TeamId, userId: UserId, role: Role) = Unit
    override fun unlinkAccount(teamId: TeamId, memberId: MemberId): UserId? = error("not used")
    override fun linkAccount(teamId: TeamId, memberId: MemberId, userId: UserId) = error("not used")
    override fun addAccountlessMember(
        teamId: TeamId,
        memberId: MemberId,
        displayName: DisplayName,
        positionId: PositionId?,
        shirtNumber: ShirtNumber?,
    ) = error("not used")

    override fun updateRole(teamId: TeamId, memberId: MemberId, role: Role) = Unit
    override fun deactivate(teamId: TeamId, memberId: MemberId) = Unit
    override fun assignPosition(teamId: TeamId, memberId: MemberId, positionId: PositionId?) = Unit
    override fun applyMemberEdit(
        teamId: TeamId,
        memberId: MemberId,
        displayName: DisplayName,
        role: Role?,
        positionId: PositionId?,
        shirtNumber: ShirtNumber?,
        markOnboardedAt: Instant?,
        ownAccount: UserId?,
    ) = Unit
    override fun markOnboarded(teamId: TeamId, memberId: MemberId, at: Instant) = Unit
    override fun countAdmins(teamId: TeamId): Int = admins.size
    override fun countByPosition(teamId: TeamId, positionId: PositionId): Int = 0
}

private class FixedEventTypeRepo(private val types: List<EventType>) : EventTypeRepository {
    override fun findAll(): List<EventType> = types.filterNot { it.archived }
    override fun findById(id: EventTypeId): EventType? = types.find { it.id == id }
    override fun countTargetsForPosition(positionId: PositionId): Int = error("unused")
    override fun create(name: EventTypeName, color: HexColor?, rosterDefault: RosterRequirement): EventType =
        error("unused")
    override fun update(
        id: EventTypeId,
        name: EventTypeName,
        color: HexColor?,
        rosterDefault: RosterRequirement,
    ): EventType = error("unused")
    override fun archive(id: EventTypeId, migrateEventsTo: EventTypeId?): EventType = error("unused")
    override fun unarchive(id: EventTypeId): EventType = error("unused")
}

private class StoringEventRepo(private val existing: List<Event> = emptyList()) : EventRepository {
    val saved = mutableListOf<Event>()

    override fun findById(id: EventId): Event? = existing.find { it.id == id }
    override fun findByRecurringGroup(group: UUID): List<Event> = existing.filter { it.recurringGroup == group }
    override fun save(event: Event): Event = event.also { saved += it }
    override fun saveAll(events: List<Event>): List<Event> = events.also { saved += it }
    override fun updateAll(events: List<Event>) {
        saved += events
    }
    override fun findByIds(ids: List<EventId>): List<Event> = error("unused")
    override fun findUpcoming(since: Instant): List<Event> = error("unused")
    override fun findMostRecent(limit: Int): List<Event> = error("unused")
    override fun deleteById(id: EventId) = error("unused")
    override fun deleteAllById(ids: List<EventId>) = error("unused")
    override fun countTargetsForPosition(positionId: PositionId): Int = error("unused")
}

private class UnsetSeasonRepo : SeasonRepository {
    override fun get() = Season.UNSET
    override fun save(season: Season) = error("unused")
}

/**
 * Answers [findMostRecent] honestly — at most [limit] rows, newest first — and records the limit it
 * was asked for. That is what lets these tests state the cap policy without a database: how many
 * rows the service asks for, how many it hands back, and when it warns. Whether that limit actually
 * reaches SQL is a different claim, proven against real Postgres in `EventHistoryCapIT`.
 */
private class RecordingEventRepo(private val available: Int) : EventRepository {
    var requestedLimit: Int? = null

    override fun findMostRecent(limit: Int): List<Event> {
        requestedLimit = limit
        return (0 until minOf(limit, available)).map { historyEvent(it) }
    }

    override fun findById(id: EventId): Event? = error("unused")
    override fun findByIds(ids: List<EventId>): List<Event> = error("unused")
    override fun findUpcoming(since: Instant): List<Event> = error("unused")
    override fun findByRecurringGroup(group: UUID): List<Event> = error("unused")
    override fun save(event: Event): Event = error("unused")
    override fun saveAll(events: List<Event>): List<Event> = error("unused")
    override fun updateAll(events: List<Event>) = error("unused")
    override fun deleteById(id: EventId) = error("unused")
    override fun deleteAllById(ids: List<EventId>) = error("unused")
    override fun countTargetsForPosition(positionId: PositionId): Int = error("unused")

    private fun historyEvent(index: Int) = Event(
        id = EventId(UUID.randomUUID()),
        eventType = EventType(EventTypeId(UUID.randomUUID()), EventTypeName("Training"), null),
        title = EventTitle("Event $index"),
        description = null,
        startTime = Instant.EPOCH.minusSeconds(index.toLong()),
        endTime = Instant.EPOCH.minusSeconds(index.toLong()).plusSeconds(3600),
        location = null,
        recurringGroup = null,
        createdBy = MemberId.random(),
        createdAt = Instant.EPOCH,
    )
}

class EventServiceTest : FunSpec() {
    init {
        val teamId = TeamId(UUID.randomUUID())
        val nonAdmin = UserId.random()

        val service = EventService(
            ExplodingEventRepo(),
            ExplodingEventTypeRepo(),
            ExplodingSeasonRepo(),
            ExplodingPositionRepo(),
            AuthorizationService(EventFakeMemberRepo(admins = emptySet()), FakeActAsGateway()),
            Clock.fixed(Instant.EPOCH, ZoneOffset.UTC),
        )

        val potential = PotentialEvent(
            eventTypeId = EventTypeId(UUID.randomUUID()),
            title = EventTitle("Match"),
            description = null,
            startTime = Instant.parse("2026-08-01T20:00:00Z"),
            endTime = Instant.parse("2026-08-01T22:00:00Z"),
            location = null,
        )

        test("createEvent by a non-admin is rejected before any repository access") {
            shouldThrow<NotTeamAdminException> { service.createEvent(nonAdmin, teamId, potential) }
        }

        test("updateEvent by a non-admin is rejected before any repository access") {
            shouldThrow<NotTeamAdminException> {
                service.updateEvent(
                    callerId = nonAdmin,
                    teamId = teamId,
                    id = EventId(UUID.randomUUID()),
                    scope = EventSeriesScope.THIS,
                    eventTypeId = EventTypeId(UUID.randomUUID()),
                    title = EventTitle("x"),
                    description = null,
                    startTime = potential.startTime,
                    endTime = potential.endTime,
                    location = null,
                )
            }
        }

        test("deleteEvent by a non-admin is rejected before any repository access") {
            shouldThrow<NotTeamAdminException> {
                service.deleteEvent(nonAdmin, teamId, EventId(UUID.randomUUID()), EventSeriesScope.THIS)
            }
        }

        test("createRecurringEvents by a non-admin is rejected before any repository access") {
            shouldThrow<NotTeamAdminException> {
                service.createRecurringEvents(
                    callerId = nonAdmin,
                    teamId = teamId,
                    eventTypeId = EventTypeId(UUID.randomUUID()),
                    title = EventTitle("Training"),
                    description = null,
                    location = null,
                    timeOfDay = LocalTime.of(20, 0),
                    durationMinutes = 90,
                    references = emptyList(),
                    recurrence = Recurrence(
                        frequency = RecurrenceFrequency.WEEKLY,
                        weekdays = setOf(DayOfWeek.TUESDAY),
                        startDate = LocalDate.of(2026, 8, 1),
                        endDate = LocalDate.of(2026, 8, 31),
                    ),
                )
            }
        }

        val admin = UserId.random()
        val activeType = EventType(EventTypeId(UUID.randomUUID()), EventTypeName("Training"), null)
        val archivedType = EventType(EventTypeId(UUID.randomUUID()), EventTypeName("Old"), null, archived = true)
        val otherArchivedType = EventType(EventTypeId(UUID.randomUUID()), EventTypeName("Older"), null, archived = true)

        fun adminServiceOver(events: StoringEventRepo) = EventService(
            events,
            FixedEventTypeRepo(listOf(activeType, archivedType, otherArchivedType)),
            UnsetSeasonRepo(),
            ExplodingPositionRepo(),
            AuthorizationService(EventFakeMemberRepo(admins = setOf(admin)), FakeActAsGateway()),
            Clock.fixed(Instant.EPOCH, ZoneOffset.UTC),
        )

        fun eventOf(type: EventType) = Event(
            id = EventId.random(),
            eventType = type,
            title = EventTitle("Match"),
            description = null,
            startTime = potential.startTime,
            endTime = potential.endTime,
            location = null,
            recurringGroup = null,
            createdBy = MemberId(admin.value),
            createdAt = Instant.EPOCH,
        )

        fun EventService.updateTo(event: Event, typeId: EventTypeId) = updateEvent(
            callerId = admin,
            teamId = teamId,
            id = event.id,
            scope = EventSeriesScope.THIS,
            eventTypeId = typeId,
            title = EventTitle("Renamed"),
            description = null,
            startTime = event.startTime,
            endTime = event.endTime,
            location = null,
        )

        fun EventService.recurringOn(typeId: EventTypeId) = createRecurringEvents(
            callerId = admin,
            teamId = teamId,
            eventTypeId = typeId,
            title = EventTitle("Training"),
            description = null,
            location = null,
            timeOfDay = LocalTime.of(20, 0),
            durationMinutes = 90,
            references = emptyList(),
            recurrence = Recurrence(
                frequency = RecurrenceFrequency.WEEKLY,
                weekdays = setOf(DayOfWeek.TUESDAY),
                startDate = LocalDate.of(2026, 8, 1),
                endDate = LocalDate.of(2026, 8, 31),
            ),
        )

        test("createEvent on an archived event type is rejected and nothing is saved") {
            val events = StoringEventRepo()

            shouldThrow<EventTypeArchivedException> {
                adminServiceOver(events).createEvent(admin, teamId, potential.copy(eventTypeId = archivedType.id))
            }

            events.saved shouldBe emptyList()
        }

        test("createEvent on an active event type still works") {
            val events = StoringEventRepo()

            adminServiceOver(events).createEvent(admin, teamId, potential.copy(eventTypeId = activeType.id))

            events.saved.single().eventType shouldBe activeType
        }

        test("createRecurringEvents on an archived event type is rejected and nothing is saved") {
            val events = StoringEventRepo()

            shouldThrow<EventTypeArchivedException> { adminServiceOver(events).recurringOn(archivedType.id) }

            events.saved shouldBe emptyList()
        }

        test("createRecurringEvents on an active event type still works") {
            val events = StoringEventRepo()

            adminServiceOver(events).recurringOn(activeType.id)

            events.saved.isNotEmpty() shouldBe true
        }

        test("updateEvent that keeps the event's current archived type is allowed") {
            val event = eventOf(archivedType)
            val events = StoringEventRepo(listOf(event))

            adminServiceOver(events).updateTo(event, archivedType.id)

            events.saved.single().eventType shouldBe archivedType
        }

        test("updateEvent that moves the event to a different archived type is rejected") {
            val event = eventOf(otherArchivedType)
            val events = StoringEventRepo(listOf(event))

            shouldThrow<EventTypeArchivedException> { adminServiceOver(events).updateTo(event, archivedType.id) }

            events.saved shouldBe emptyList()
        }

        test("updateEvent that moves an active-typed event to an archived type is rejected") {
            val event = eventOf(activeType)
            val events = StoringEventRepo(listOf(event))

            shouldThrow<EventTypeArchivedException> { adminServiceOver(events).updateTo(event, archivedType.id) }

            events.saved shouldBe emptyList()
        }

        test("updateEvent that moves an archived-typed event to an active type is allowed") {
            val event = eventOf(archivedType)
            val events = StoringEventRepo(listOf(event))

            adminServiceOver(events).updateTo(event, activeType.id)

            events.saved.single().eventType shouldBe activeType
        }

        fun serviceOverHistoryOf(available: Int): Pair<EventService, RecordingEventRepo> {
            val repo = RecordingEventRepo(available)
            return EventService(
                repo,
                ExplodingEventTypeRepo(),
                ExplodingSeasonRepo(),
                ExplodingPositionRepo(),
                AuthorizationService(EventFakeMemberRepo(admins = emptySet()), FakeActAsGateway()),
                Clock.fixed(Instant.EPOCH, ZoneOffset.UTC),
            ) to repo
        }

        fun warningsWhile(block: () -> Unit): List<String> {
            val logger = LoggerFactory.getLogger(EventService::class.java) as Logger
            val appender = ListAppender<ILoggingEvent>().also { it.start() }
            logger.addAppender(appender)
            try {
                block()
            } finally {
                logger.detachAppender(appender)
                appender.stop()
            }
            return appender.list.filter { it.level == Level.WARN }.map { it.formattedMessage }
        }

        test("getAllEvents asks for one row beyond the cap, which is what separates 'at' from 'over'") {
            val (service, repo) = serviceOverHistoryOf(EventService.EVENT_HISTORY_CAP + 1)

            service.getAllEvents(teamId)

            repo.requestedLimit shouldBe EventService.EVENT_HISTORY_CAP + 1
        }

        test("over the cap, exactly the cap comes back and the oldest row is the one dropped") {
            val (service, _) = serviceOverHistoryOf(EventService.EVENT_HISTORY_CAP + 1)

            val events = service.getAllEvents(teamId)

            events.map { it.title.value } shouldContainExactly
                (0 until EventService.EVENT_HISTORY_CAP).map { "Event $it" }
        }

        test("exactly at the cap, everything comes back and nothing is warned about") {
            val (service, _) = serviceOverHistoryOf(EventService.EVENT_HISTORY_CAP)

            var events: List<Event> = emptyList()
            val warnings = warningsWhile { events = service.getAllEvents(teamId) }

            events.size shouldBe EventService.EVENT_HISTORY_CAP
            warnings shouldBe emptyList()
        }

        test("over the cap, one WARN names the team and the cap") {
            val (service, _) = serviceOverHistoryOf(EventService.EVENT_HISTORY_CAP + 1)

            val warnings = warningsWhile { service.getAllEvents(teamId) }

            warnings.size shouldBe 1
            warnings.single() shouldContain teamId.value.toString()
            warnings.single() shouldContain EventService.EVENT_HISTORY_CAP.toString()
        }

    }
}
