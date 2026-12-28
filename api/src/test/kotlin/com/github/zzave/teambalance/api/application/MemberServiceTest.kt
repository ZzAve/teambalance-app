package com.github.zzave.teambalance.api.application

import com.github.zzave.teambalance.api.domain.port.CalendarLinkRepository
import com.github.zzave.teambalance.api.domain.model.TokenHash
import com.github.zzave.teambalance.api.domain.model.CalendarLinkOptions
import com.github.zzave.teambalance.api.domain.model.CalendarLinkLabel
import com.github.zzave.teambalance.api.domain.model.CalendarLinkId
import com.github.zzave.teambalance.api.domain.model.CalendarLink
import com.github.zzave.teambalance.api.domain.exception.CannotChangeOwnRoleException
import com.github.zzave.teambalance.api.domain.exception.LastAdminException
import com.github.zzave.teambalance.api.domain.exception.MemberNotFoundException
import com.github.zzave.teambalance.api.domain.exception.NameTakenException
import com.github.zzave.teambalance.api.domain.exception.NotTeamAdminException
import com.github.zzave.teambalance.api.domain.exception.PositionNotFoundException
import com.github.zzave.teambalance.api.domain.exception.ShirtNumberTakenException
import com.github.zzave.teambalance.api.domain.model.DisplayName
import com.github.zzave.teambalance.api.domain.model.Email
import com.github.zzave.teambalance.api.domain.model.Language
import com.github.zzave.teambalance.api.domain.model.MemberId
import com.github.zzave.teambalance.api.domain.model.Position
import com.github.zzave.teambalance.api.domain.model.PositionId
import com.github.zzave.teambalance.api.domain.model.PositionKind
import com.github.zzave.teambalance.api.domain.model.PositionLabel
import com.github.zzave.teambalance.api.domain.model.Role
import com.github.zzave.teambalance.api.domain.model.ShirtNumber
import com.github.zzave.teambalance.api.domain.model.TeamId
import com.github.zzave.teambalance.api.domain.model.TenantRouting
import com.github.zzave.teambalance.api.domain.model.TeamMember
import com.github.zzave.teambalance.api.domain.model.User
import com.github.zzave.teambalance.api.domain.model.UserId
import com.github.zzave.teambalance.api.domain.port.PositionRepository
import com.github.zzave.teambalance.api.domain.port.TeamMemberRepository
import com.github.zzave.teambalance.api.domain.port.UserRepository
import io.kotest.assertions.throwables.shouldThrow
import io.kotest.core.spec.style.FunSpec
import io.kotest.matchers.shouldBe
import java.util.UUID

// MemberService only deletes links on Unlink, which UnlinkMemberIT covers against the database.
private fun noCalendarLinks() = object : CalendarLinkRepository {
    override fun findByUser(userId: UserId): List<CalendarLink> = error("unused")
    override fun findByTokenHash(hash: TokenHash): CalendarLink? = error("unused")
    override fun saveWithinCap(link: CalendarLink, max: Int): Boolean = error("unused")
    override fun updateOwned(id: CalendarLinkId, userId: UserId, label: CalendarLinkLabel?, options: CalendarLinkOptions) =
        error("unused")
    override fun deleteOwned(id: CalendarLinkId, userId: UserId): Boolean = error("unused")
    override fun deleteAllOfUser(userId: UserId): Int = error("unused")
}

private class FakeMemberUserRepo(users: List<User>) : UserRepository {
    val store = users.associateBy { it.id }.toMutableMap()
    override fun findById(id: UserId): User? = store[id]
    override fun findByEmail(email: Email): User? = store.values.firstOrNull { it.email == email }
    override fun save(user: User): User {
        store[user.id] = user
        return user
    }
    override fun findLastActiveTeamId(userId: UserId): TeamId? = null
    override fun forgetActiveTeam(userId: UserId, teamId: TeamId) = Unit
    override fun rememberActiveTeam(userId: UserId, teamId: TeamId) = Unit
    override fun findLanguage(userId: UserId): Language? = null
    override fun saveLanguage(userId: UserId, language: Language) = Unit
}

// Reads display names from [userRepo] so a save() is reflected by a later findByTeamId — mirroring the
// JPA adapter, which sources displayName from public.users rather than team_members. Tracks role and
// active state per (teamId, userId) so admin/role/deactivation rules can be exercised in-memory.
private class FakeMembershipRepo(
    private val userRepo: FakeMemberUserRepo,
    seed: Map<TeamId, List<Pair<UserId, Role>>>,
    // A Member id that is not the Account id, so a comparison of one with the other cannot pass by accident.
    private val memberIds: Map<UserId, MemberId>,
) : TeamMemberRepository {
    private data class Membership(
        var role: Role,
        var active: Boolean,
        var positionId: PositionId? = null,
        var onboarded: Boolean = false,
        var shirtNumber: ShirtNumber? = null,
    )

    private val store: MutableMap<Pair<TeamId, UserId>, Membership> =
        seed.flatMap { (teamId, members) ->
            members.map { (uid, role) -> (teamId to uid) to Membership(role, active = true) }
        }.toMap().toMutableMap()

    private fun accountOf(memberId: MemberId): UserId = memberIds.entries.first { it.value == memberId }.key

    override fun findByTeamId(teamId: TeamId): List<TeamMember> =
        store.filterKeys { it.first == teamId }
            .filterValues { it.active }
            .mapNotNull { (key, membership) ->
                userRepo.findById(key.second)?.let {
                    TeamMember(
                        memberId = memberIds.getValue(it.id),
                        accountId = it.id,
                        displayName = it.displayName,
                        permission = membership.role,
                        positionId = membership.positionId,
                        position = null,
                        onboarded = membership.onboarded,
                        shirtNumber = membership.shirtNumber,
                    )
                }
            }

    override fun findDisplayName(teamId: TeamId, memberId: MemberId): DisplayName? =
        userRepo.findById(accountOf(memberId))?.displayName
    override fun findMembersByIds(teamId: TeamId, memberIds: Set<MemberId>) = emptyMap<MemberId, TeamMember>()
    override fun findRole(teamId: TeamId, userId: UserId): Role? =
        store[teamId to userId]?.takeIf { it.active }?.role
    override fun findFormerMemberIds(teamId: TeamId, memberIds: Set<MemberId>): Set<MemberId> = emptySet()
    override fun findRoleOfMember(teamId: TeamId, memberId: MemberId): Role? =
        memberIds.entries.firstOrNull { it.value == memberId }?.let { findRole(teamId, it.key) }
    override fun findMemberId(teamId: TeamId, userId: UserId): MemberId? =
        memberIds[userId]?.takeIf { store[teamId to userId]?.active == true }
    override fun findTenantRouting(teamId: TeamId, userId: UserId): TenantRouting? = null
    override fun findSoleTenantRouting(userId: UserId): TenantRouting? = null
    override fun addMember(teamId: TeamId, userId: UserId, role: Role) = Unit
    override fun unlinkAccount(teamId: TeamId, memberId: MemberId): UserId? = error("unused")
    override fun linkAccount(teamId: TeamId, memberId: MemberId, userId: UserId) = error("not used")
    override fun addAccountlessMember(
        teamId: TeamId,
        memberId: MemberId,
        displayName: DisplayName,
        positionId: PositionId?,
        shirtNumber: ShirtNumber?,
    ) = error("not used")

    override fun updateRole(teamId: TeamId, memberId: MemberId, role: Role) {
        store[teamId to accountOf(memberId)]?.role = role
    }
    override fun deactivate(teamId: TeamId, memberId: MemberId) {
        store[teamId to accountOf(memberId)]?.apply {
            active = false
            shirtNumber = null
        }
    }
    override fun assignPosition(teamId: TeamId, memberId: MemberId, positionId: PositionId?) {
        store[teamId to accountOf(memberId)]?.positionId = positionId
    }
    override fun markOnboarded(teamId: TeamId, memberId: MemberId, at: java.time.Instant) {
        store[teamId to accountOf(memberId)]?.onboarded = true
    }
    override fun applyMemberEdit(
        teamId: TeamId,
        memberId: MemberId,
        displayName: DisplayName,
        role: Role?,
        positionId: PositionId?,
        shirtNumber: ShirtNumber?,
        markOnboardedAt: java.time.Instant?,
        ownAccount: UserId?,
    ) {
        editedRoles += role
        editedAccounts += ownAccount
        val userId = accountOf(memberId)
        userRepo.findById(userId)?.let { userRepo.save(it.copy(displayName = displayName)) }
        store[teamId to userId]?.apply {
            role?.let { this.role = it }
            this.positionId = positionId
            this.shirtNumber = shirtNumber
            if (markOnboardedAt != null) onboarded = true
        }
    }
    // The role each applyMemberEdit was given, null meaning "leave it".
    val editedRoles = mutableListOf<Role?>()
    // Likewise the Account the write is tied to, null meaning an Admin's edit of someone else.
    val editedAccounts = mutableListOf<UserId?>()

    override fun countAdmins(teamId: TeamId): Int =
        store.count { it.key.first == teamId && it.value.active && it.value.role == Role.ADMIN }

    override fun countByPosition(teamId: TeamId, positionId: PositionId): Int =
        store.count { it.value.active && it.value.positionId == positionId }
}

// Positions of ONE tenant, keyed by id. Since ADR-0026 the schema scopes them, so "a position of
// another team" is simply an id this repository does not hold — the same rejection path as an id
// that never existed, which is why the fake no longer tracks an owning team.
private class MemberFakePositionRepo(seed: List<Pair<PositionId, String>>) : PositionRepository {
    private val store: MutableMap<PositionId, PositionLabel> =
        seed.associate { (id, label) -> id to PositionLabel(label) }.toMutableMap()

    override fun list(): List<Position> =
        store.map { Position(it.key, it.value) }.sortedBy { it.label.value }
    override fun create(label: PositionLabel): Position {
        val id = PositionId(UUID.randomUUID())
        store[id] = label
        return Position(id, label)
    }
    override fun rename(id: PositionId, label: PositionLabel): Position {
        store[id] = label
        return Position(id, label)
    }
    override fun setKind(id: PositionId, kind: PositionKind): Position = Position(id, store.getValue(id), kind)
    override fun delete(id: PositionId) { store.remove(id) }
    override fun findById(id: PositionId): Position? = store[id]?.let { Position(id, it) }
    override fun exists(positionId: PositionId): Boolean = store.containsKey(positionId)
}

class MemberServiceTest : FunSpec() {

    init {
        val teamId = TeamId(UUID.randomUUID())
        val janId = UserId.random()
        val lisaId = UserId.random()
        val janMember = MemberId.random()
        val lisaMember = MemberId.random()

        val setterPositionId = PositionId(UUID.randomUUID())
        // Not seeded into the repo: since ADR-0026 an id belonging to another team and an id that
        // never existed are indistinguishable here, because the tenant schema — not a predicate —
        // decides what this repository can see.
        val foreignPositionId = PositionId(UUID.randomUUID())

        val fixedClock = java.time.Clock.fixed(java.time.Instant.parse("2026-07-22T10:00:00Z"), java.time.ZoneOffset.UTC)

        fun newService(
            janRole: Role = Role.ADMIN,
            lisaRole: Role = Role.USER,
        ): Triple<MemberService, FakeMemberUserRepo, FakeMembershipRepo> {
            val userRepo = FakeMemberUserRepo(
                listOf(
                    User(id = janId, email = Email("jan@test.com"), displayName = DisplayName("Jan de Vries")),
                    User(id = lisaId, email = Email("lisa@test.com"), displayName = DisplayName("Lisa Bakker")),
                ),
            )
            val memberRepo = FakeMembershipRepo(
                userRepo,
                mapOf(teamId to listOf(janId to janRole, lisaId to lisaRole)),
                mapOf(janId to janMember, lisaId to lisaMember),
            )
            val positionRepo = MemberFakePositionRepo(listOf(setterPositionId to "Setter"))
            return Triple(
                MemberService(
                    userRepo,
                    memberRepo,
                    positionRepo,
                    AuthorizationService(memberRepo, FakeActAsGateway()),
                    fixedClock,
                    InMemoryInvitationRepository(),
                    noCalendarLinks(),
                ),
                userRepo,
                memberRepo,
            )
        }

        test("getMember returns the team member for the user") {
            val (service, _, _) = newService()
            service.getMember(teamId, janMember).displayName shouldBe DisplayName("Jan de Vries")
        }

        test("getMember throws MemberNotFoundException for a user not on the team") {
            val (service, _, _) = newService()
            shouldThrow<MemberNotFoundException> { service.getMember(teamId, MemberId.random()) }
        }

        test("updateOwnDisplayName trims surrounding whitespace") {
            val (service, userRepo, _) = newService()
            service.updateOwnDisplayName(teamId, janId, "  Jan Janssen  ").displayName shouldBe DisplayName("Jan Janssen")
            userRepo.findById(janId)?.displayName shouldBe DisplayName("Jan Janssen")
        }

        test("updateOwnDisplayName rejects a blank name") {
            val (service, _, _) = newService()
            shouldThrow<IllegalArgumentException> { service.updateOwnDisplayName(teamId, janId, "   ") }
        }

        test("updateOwnDisplayName rejects a name longer than 100 characters") {
            val (service, _, _) = newService()
            shouldThrow<IllegalArgumentException> { service.updateOwnDisplayName(teamId, janId, "a".repeat(101)) }
        }

        test("updateOwnDisplayName rejects a name another member already uses (case-insensitive)") {
            val (service, _, _) = newService()
            shouldThrow<NameTakenException> { service.updateOwnDisplayName(teamId, janId, "lisa bakker") }
        }

        test("updateOwnDisplayName allows keeping the user's own current name") {
            val (service, _, _) = newService()
            service.updateOwnDisplayName(teamId, janId, "Jan de Vries").displayName shouldBe DisplayName("Jan de Vries")
        }

        test("a write on the caller's own Member is tied to their Account, an edit of someone else is not") {
            val (service, _, memberRepo) = newService()
            service.completeOnboarding(janId, teamId, "Jan de Vries", null)
            service.updateMember(janId, teamId, janMember, "Jan de Vries", Role.ADMIN)
            service.updateMember(janId, teamId, lisaMember, "Lisa Bakker", Role.USER)

            memberRepo.editedAccounts shouldBe listOf(janId, janId, null)
        }

        test("listMembers returns the full team roster") {
            val (service, _, _) = newService()
            service.listMembers(teamId).map { it.displayName }.toSet() shouldBe
                setOf(DisplayName("Jan de Vries"), DisplayName("Lisa Bakker"))
        }

        test("admin updateMember edits another member's name and role") {
            val (service, userRepo, memberRepo) = newService()
            val updated = service.updateMember(janId, teamId, lisaMember, "Lisa Nova", Role.ADMIN)
            updated.displayName shouldBe DisplayName("Lisa Nova")
            updated.permission shouldBe Role.ADMIN
            userRepo.findById(lisaId)?.displayName shouldBe DisplayName("Lisa Nova")
            memberRepo.findRole(teamId, lisaId) shouldBe Role.ADMIN
        }

        test("admin promotes a USER to ADMIN") {
            val (service, _, memberRepo) = newService()
            service.updateMember(janId, teamId, lisaMember, "Lisa Bakker", Role.ADMIN)
            memberRepo.findRole(teamId, lisaId) shouldBe Role.ADMIN
        }

        test("admin demotes another ADMIN to USER when another admin remains") {
            val (service, _, memberRepo) = newService(lisaRole = Role.ADMIN)
            service.updateMember(janId, teamId, lisaMember, "Lisa Bakker", Role.USER)
            memberRepo.findRole(teamId, lisaId) shouldBe Role.USER
        }

        test("demoting the last remaining admin throws LastAdminException") {
            val (service, _, _) = newService()
            shouldThrow<LastAdminException> { service.updateMember(janId, teamId, janMember, "Jan de Vries", Role.USER) }
        }

        test("a USER cannot self-promote to ADMIN") {
            val (service, _, _) = newService(janRole = Role.USER, lisaRole = Role.ADMIN)
            shouldThrow<CannotChangeOwnRoleException> { service.updateMember(janId, teamId, janMember, "Jan de Vries", Role.ADMIN) }
        }

        // Self is the caller's Member id. The Account id of the same person is no Member id: it is a stranger here.
        test("a non-admin passing their own Account id as the target gets no self rights") {
            val (service, _, _) = newService(janRole = Role.USER, lisaRole = Role.ADMIN)
            shouldThrow<NotTeamAdminException> {
                service.updateMember(janId, teamId, MemberId(janId.value), "Jan de Vries", Role.USER)
            }
        }

        test("a non-admin cannot self-promote by passing their Account id as the target") {
            val (service, _, _) = newService(janRole = Role.USER, lisaRole = Role.ADMIN)
            shouldThrow<NotTeamAdminException> {
                service.updateMember(janId, teamId, MemberId(janId.value), "Jan de Vries", Role.ADMIN)
            }
        }

        test("a non-admin cannot edit another member") {
            val (service, _, _) = newService(janRole = Role.USER, lisaRole = Role.ADMIN)
            shouldThrow<NotTeamAdminException> { service.updateMember(janId, teamId, lisaMember, "Hijacked", Role.USER) }
        }

        test("updateMember rejects a name another member already uses, excluding the target") {
            val (service, _, _) = newService()
            shouldThrow<NameTakenException> { service.updateMember(janId, teamId, lisaMember, "Jan de Vries", Role.USER) }
        }

        test("removeMember deactivates the target so the roster excludes them") {
            val (service, _, _) = newService()
            service.removeMember(janId, teamId, lisaMember)
            service.listMembers(teamId).map { it.displayName } shouldBe listOf(DisplayName("Jan de Vries"))
        }

        test("removeMember by a non-admin is forbidden") {
            val (service, _, _) = newService(janRole = Role.USER, lisaRole = Role.ADMIN)
            shouldThrow<NotTeamAdminException> { service.removeMember(janId, teamId, lisaMember) }
        }

        test("removeMember refuses to remove the last remaining admin") {
            val (service, _, _) = newService()
            shouldThrow<LastAdminException> { service.removeMember(janId, teamId, janMember) }
        }

        test("admin updateMember assigns a position that belongs to the team") {
            val (service, _, _) = newService()
            val updated = service.updateMember(janId, teamId, lisaMember, "Lisa Bakker", Role.USER, setterPositionId)
            updated.positionId shouldBe setterPositionId
        }

        test("updateMember with a null positionId clears the assignment") {
            val (service, _, _) = newService()
            service.updateMember(janId, teamId, lisaMember, "Lisa Bakker", Role.USER, setterPositionId)
            val cleared = service.updateMember(janId, teamId, lisaMember, "Lisa Bakker", Role.USER, null)
            cleared.positionId shouldBe null
        }

        test("updateMember rejects a position this team does not have with PositionNotFoundException") {
            val (service, _, _) = newService()
            shouldThrow<PositionNotFoundException> {
                service.updateMember(janId, teamId, lisaMember, "Lisa Bakker", Role.USER, foreignPositionId)
            }
        }

        test("admin updateMember sets another member's shirt number") {
            val (service, _, _) = newService()
            val updated = service.updateMember(janId, teamId, lisaMember, "Lisa Bakker", Role.USER, shirtNumber = 7)
            updated.shirtNumber shouldBe ShirtNumber(7)
        }

        test("updateMember accepts a three-digit shirt number") {
            val (service, _, _) = newService()
            service.updateMember(lisaId, teamId, lisaMember, "Lisa Bakker", Role.USER, shirtNumber = 999)
                .shirtNumber shouldBe ShirtNumber(999)
        }

        test("updateMember with a null shirt number clears it") {
            val (service, _, _) = newService()
            service.updateMember(janId, teamId, lisaMember, "Lisa Bakker", Role.USER, shirtNumber = 7)
            service.updateMember(janId, teamId, lisaMember, "Lisa Bakker", Role.USER, shirtNumber = null)
                .shirtNumber shouldBe null
        }

        test("completeOnboarding with a shirt number sets it") {
            val (service, _, _) = newService()
            service.completeOnboarding(lisaId, teamId, "Lisa B", null, shirtNumber = 9).shirtNumber shouldBe ShirtNumber(9)
        }

        test("completeOnboarding with a null shirt number keeps the current one") {
            val (service, _, _) = newService()
            service.updateMember(janId, teamId, lisaMember, "Lisa Bakker", Role.USER, shirtNumber = 4)
            service.completeOnboarding(lisaId, teamId, "Lisa B", null, shirtNumber = null)
                .shirtNumber shouldBe ShirtNumber(4)
        }

        test("completeOnboarding rejects a shirt number another member wears") {
            val (service, _, _) = newService()
            service.updateMember(janId, teamId, janMember, "Jan de Vries", Role.ADMIN, shirtNumber = 7)
            shouldThrow<ShirtNumberTakenException> {
                service.completeOnboarding(lisaId, teamId, "Lisa B", null, shirtNumber = 7)
            }
        }

        test("updateMember rejects a shirt number outside 0..999") {
            val (service, _, _) = newService()
            shouldThrow<IllegalArgumentException> {
                service.updateMember(janId, teamId, lisaMember, "Lisa Bakker", Role.USER, shirtNumber = 1000)
            }
            shouldThrow<IllegalArgumentException> {
                service.updateMember(janId, teamId, lisaMember, "Lisa Bakker", Role.USER, shirtNumber = -1)
            }
        }

        test("updateMember rejects a shirt number another member wears with ShirtNumberTakenException") {
            val (service, _, _) = newService()
            service.updateMember(janId, teamId, janMember, "Jan de Vries", Role.ADMIN, shirtNumber = 7)
            shouldThrow<ShirtNumberTakenException> {
                service.updateMember(janId, teamId, lisaMember, "Lisa Bakker", Role.USER, shirtNumber = 7)
            }
        }

        test("updateMember lets a member keep their own shirt number") {
            val (service, _, _) = newService()
            service.updateMember(lisaId, teamId, lisaMember, "Lisa Bakker", Role.USER, shirtNumber = 7)
            service.updateMember(lisaId, teamId, lisaMember, "Lisa B", Role.USER, shirtNumber = 7)
                .shirtNumber shouldBe ShirtNumber(7)
        }

        test("a removed member's shirt number is free for someone else") {
            val (service, _, _) = newService()
            service.updateMember(janId, teamId, lisaMember, "Lisa Bakker", Role.USER, shirtNumber = 7)
            service.removeMember(janId, teamId, lisaMember)
            service.updateMember(janId, teamId, janMember, "Jan de Vries", Role.ADMIN, shirtNumber = 7)
                .shirtNumber shouldBe ShirtNumber(7)
        }

        test("completeOnboarding keeps the shirt number the member already has") {
            val (service, _, _) = newService()
            service.updateMember(janId, teamId, lisaMember, "Lisa Bakker", Role.USER, shirtNumber = 12)
            service.completeOnboarding(lisaId, teamId, "Lisa Nova", null)
                .shirtNumber shouldBe ShirtNumber(12)
        }

        test("completeOnboarding marks the member onboarded and applies name and position") {
            val (service, userRepo, memberRepo) = newService()
            val updated = service.completeOnboarding(lisaId, teamId, "Lisa Nova", setterPositionId)
            updated.onboarded shouldBe true
            updated.displayName shouldBe DisplayName("Lisa Nova")
            updated.positionId shouldBe setterPositionId
            userRepo.findById(lisaId)?.displayName shouldBe DisplayName("Lisa Nova")
            memberRepo.findByTeamId(teamId).first { it.memberId == lisaMember }.onboarded shouldBe true
        }

        test("completeOnboarding is idempotent - a second call keeps onboarded true") {
            val (service, _, _) = newService()
            service.completeOnboarding(lisaId, teamId, "Lisa Nova", setterPositionId)
            val again = service.completeOnboarding(lisaId, teamId, "Lisa Nova", setterPositionId)
            again.onboarded shouldBe true
        }

        test("completeOnboarding does not change the member's role") {
            val (service, _, memberRepo) = newService(lisaRole = Role.ADMIN)
            service.completeOnboarding(lisaId, teamId, "Lisa Nova", null)
            memberRepo.findRole(teamId, lisaId) shouldBe Role.ADMIN
        }

        // Writing back the role read earlier would revert a promotion committed in between.
        test("completeOnboarding does not write the role at all") {
            val (service, _, memberRepo) = newService()
            service.completeOnboarding(lisaId, teamId, "Lisa Nova", null)
            memberRepo.editedRoles shouldBe listOf(null)
        }
    }
}
