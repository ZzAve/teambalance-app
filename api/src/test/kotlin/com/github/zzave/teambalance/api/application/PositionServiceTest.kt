package com.github.zzave.teambalance.api.application

import com.github.zzave.teambalance.api.domain.exception.NotTeamAdminException
import com.github.zzave.teambalance.api.domain.exception.PositionLabelTakenException
import com.github.zzave.teambalance.api.domain.exception.PositionNotFoundException
import com.github.zzave.teambalance.api.domain.model.DisplayName
import com.github.zzave.teambalance.api.domain.model.MemberId
import com.github.zzave.teambalance.api.domain.model.Event
import com.github.zzave.teambalance.api.domain.model.EventId
import com.github.zzave.teambalance.api.domain.model.EventType
import com.github.zzave.teambalance.api.domain.model.EventTypeId
import com.github.zzave.teambalance.api.domain.model.EventTypeName
import com.github.zzave.teambalance.api.domain.model.HexColor
import com.github.zzave.teambalance.api.domain.model.Position
import com.github.zzave.teambalance.api.domain.model.PositionId
import com.github.zzave.teambalance.api.domain.model.PositionKind
import com.github.zzave.teambalance.api.domain.model.PositionLabel
import com.github.zzave.teambalance.api.domain.model.Role
import com.github.zzave.teambalance.api.domain.model.RosterRequirement
import com.github.zzave.teambalance.api.domain.model.TeamId
import com.github.zzave.teambalance.api.domain.model.TeamMember
import com.github.zzave.teambalance.api.domain.model.TenantRouting
import com.github.zzave.teambalance.api.domain.model.UserId
import com.github.zzave.teambalance.api.domain.model.ShirtNumber
import com.github.zzave.teambalance.api.domain.port.EventRepository
import com.github.zzave.teambalance.api.domain.port.EventTypeRepository
import com.github.zzave.teambalance.api.domain.port.PositionRepository
import com.github.zzave.teambalance.api.domain.port.TeamMemberRepository
import io.kotest.assertions.throwables.shouldThrow
import io.kotest.core.spec.style.FunSpec
import io.kotest.matchers.shouldBe
import java.time.Instant
import java.util.UUID

// In-memory positions keyed by id. No owning-team tag since ADR-0026: the fake stands in for one
// tenant's schema, which is what "this team's positions" now means — a position from another team is
// not a row this repository can see at all, rather than a row it must filter out.
private class PosFakePositionRepo : PositionRepository {
    private val store: MutableMap<PositionId, Position> = mutableMapOf()

    override fun list(): List<Position> = store.values.sortedBy { it.label.value }

    override fun create(label: PositionLabel): Position {
        val id = PositionId(UUID.randomUUID())
        return Position(id, label).also { store[id] = it }
    }

    override fun rename(id: PositionId, label: PositionLabel): Position =
        store.getValue(id).copy(label = label).also { store[id] = it }

    override fun setKind(id: PositionId, kind: PositionKind): Position =
        store.getValue(id).copy(kind = kind).also { store[id] = it }

    override fun delete(id: PositionId) {
        store.remove(id)
    }

    override fun findById(id: PositionId): Position? = store[id]
    override fun exists(positionId: PositionId): Boolean = store.containsKey(positionId)
}

private const val TYPE_TARGETS = 2
private const val EVENT_TARGETS = 5
private const val MEMBERS_ON_POSITION = 3

private class CountingEventTypeRepo : EventTypeRepository {
    override fun countTargetsForPosition(positionId: PositionId): Int = TYPE_TARGETS
    override fun findAll(): List<EventType> = error("unused")
    override fun findById(id: EventTypeId): EventType? = error("unused")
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

private class CountingEventRepo : EventRepository {
    override fun countTargetsForPosition(positionId: PositionId): Int = EVENT_TARGETS
    override fun findById(id: EventId): Event? = error("unused")
    override fun findByIds(ids: List<EventId>): List<Event> = error("unused")
    override fun findUpcoming(since: Instant): List<Event> = error("unused")
    override fun findMostRecent(limit: Int): List<Event> = error("unused")
    override fun findByRecurringGroup(group: UUID): List<Event> = error("unused")
    override fun save(event: Event): Event = error("unused")
    override fun saveAll(events: List<Event>): List<Event> = error("unused")
    override fun updateAll(events: List<Event>) = error("unused")
    override fun deleteById(id: EventId) = error("unused")
    override fun deleteAllById(ids: List<EventId>) = error("unused")
}

private class FakeAdminRepo(private val admins: Set<UserId>) : TeamMemberRepository {
    override fun findRole(teamId: TeamId, userId: UserId): Role? = if (userId in admins) Role.ADMIN else Role.USER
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
    override fun countByPosition(teamId: TeamId, positionId: PositionId): Int = MEMBERS_ON_POSITION
}

class PositionServiceTest : FunSpec() {
    init {
        val teamId = TeamId(UUID.randomUUID())
        val adminId = UserId.random()
        val userId = UserId.random()

        fun newService(): Pair<PositionService, PosFakePositionRepo> {
            val positions = PosFakePositionRepo()
            val service = PositionService(
                positionRepository = positions,
                eventTypeRepository = CountingEventTypeRepo(),
                eventRepository = CountingEventRepo(),
                teamMemberRepository = FakeAdminRepo(setOf(adminId)),
                authorizationService = AuthorizationService(FakeAdminRepo(setOf(adminId)), FakeActAsGateway()),
            )
            return service to positions
        }

        test("createPosition trims the label and stores it") {
            val (service, _) = newService()
            service.createPosition(adminId, teamId, "  Setter  ").label shouldBe PositionLabel("Setter")
        }

        test("listPositions returns the team's positions") {
            val (service, _) = newService()
            service.createPosition(adminId, teamId, "Setter")
            service.createPosition(adminId, teamId, "Libero")
            service.listPositions().map { it.label.value } shouldBe listOf("Libero", "Setter")
        }

        test("createPosition rejects a duplicate label case-insensitively with 409") {
            val (service, _) = newService()
            service.createPosition(adminId, teamId, "Setter")
            shouldThrow<PositionLabelTakenException> { service.createPosition(adminId, teamId, "setter") }
        }

        test("createPosition by a non-admin is forbidden") {
            val (service, _) = newService()
            shouldThrow<NotTeamAdminException> { service.createPosition(userId, teamId, "Setter") }
        }

        test("renamePosition updates the label") {
            val (service, _) = newService()
            val created = service.createPosition(adminId, teamId, "Setter")
            service.renamePosition(adminId, teamId, created.id, "Playmaker").label shouldBe PositionLabel("Playmaker")
        }

        test("renamePosition to another existing label returns 409") {
            val (service, _) = newService()
            service.createPosition(adminId, teamId, "Setter")
            val libero = service.createPosition(adminId, teamId, "Libero")
            shouldThrow<PositionLabelTakenException> { service.renamePosition(adminId, teamId, libero.id, "Setter") }
        }

        test("renamePosition of an unknown id returns 404") {
            val (service, _) = newService()
            shouldThrow<PositionNotFoundException> {
                service.renamePosition(adminId, teamId, PositionId(UUID.randomUUID()), "X")
            }
        }

        test("a new position plays until an admin says otherwise") {
            val (service, _) = newService()
            service.createPosition(adminId, teamId, "Setter").kind shouldBe PositionKind.PLAYING
        }

        test("setPositionKind marks a position as staff, and back again") {
            val (service, _) = newService()
            val created = service.createPosition(adminId, teamId, "Trainer")

            service.setPositionKind(adminId, teamId, created.id, PositionKind.STAFF).kind shouldBe PositionKind.STAFF
            service.listPositions().single().kind shouldBe PositionKind.STAFF

            service.setPositionKind(adminId, teamId, created.id, PositionKind.PLAYING)
            service.listPositions().single().kind shouldBe PositionKind.PLAYING
        }

        test("setPositionKind of an unknown id returns 404") {
            val (service, _) = newService()
            shouldThrow<PositionNotFoundException> {
                service.setPositionKind(adminId, teamId, PositionId(UUID.randomUUID()), PositionKind.STAFF)
            }
        }

        test("renaming a staff position keeps it staff") {
            val (service, _) = newService()
            val created = service.createPosition(adminId, teamId, "Trainer")
            service.setPositionKind(adminId, teamId, created.id, PositionKind.STAFF)

            service.renamePosition(adminId, teamId, created.id, "Coach").kind shouldBe PositionKind.STAFF
        }

        test("deletePosition removes the position") {
            val (service, positions) = newService()
            val created = service.createPosition(adminId, teamId, "Setter")
            service.deletePosition(adminId, teamId, created.id)
            positions.findById(created.id) shouldBe null
        }

        test("deletePosition of an unknown id returns 404") {
            val (service, _) = newService()
            shouldThrow<PositionNotFoundException> {
                service.deletePosition(adminId, teamId, PositionId(UUID.randomUUID()))
            }
        }

        test("positionUsage reports the type defaults, event overrides and members that name it") {
            val (service, _) = newService()
            val created = service.createPosition(adminId, teamId, "Setter")

            val usage = service.positionUsage(adminId, teamId, created.id)

            usage.eventTypeCount.value shouldBe TYPE_TARGETS
            usage.eventCount.value shouldBe EVENT_TARGETS
            usage.memberCount.value shouldBe MEMBERS_ON_POSITION
        }

        test("positionUsage of an unknown id returns 404") {
            val (service, _) = newService()
            shouldThrow<PositionNotFoundException> {
                service.positionUsage(adminId, teamId, PositionId(UUID.randomUUID()))
            }
        }

        test("mutations by a non-admin are forbidden") {
            val (service, _) = newService()
            val created = service.createPosition(adminId, teamId, "Setter")
            shouldThrow<NotTeamAdminException> { service.renamePosition(userId, teamId, created.id, "X") }
            shouldThrow<NotTeamAdminException> {
                service.setPositionKind(userId, teamId, created.id, PositionKind.STAFF)
            }
            shouldThrow<NotTeamAdminException> { service.deletePosition(userId, teamId, created.id) }
            shouldThrow<NotTeamAdminException> { service.positionUsage(userId, teamId, created.id) }
        }
    }
}
