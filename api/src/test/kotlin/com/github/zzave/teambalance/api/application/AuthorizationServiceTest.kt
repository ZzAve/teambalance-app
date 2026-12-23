package com.github.zzave.teambalance.api.application

import com.github.zzave.teambalance.api.domain.exception.ActAsExpiredException
import com.github.zzave.teambalance.api.domain.exception.MemberNotFoundException
import com.github.zzave.teambalance.api.domain.exception.NoTeamMembershipException
import com.github.zzave.teambalance.api.domain.exception.NotTeamAdminException
import com.github.zzave.teambalance.api.domain.exception.NotUnderActAsException
import com.github.zzave.teambalance.api.domain.model.ActAs
import com.github.zzave.teambalance.api.domain.model.MemberId
import com.github.zzave.teambalance.api.domain.model.DisplayName
import com.github.zzave.teambalance.api.domain.model.PositionId
import com.github.zzave.teambalance.api.domain.model.Role
import com.github.zzave.teambalance.api.domain.model.TeamId
import com.github.zzave.teambalance.api.domain.model.TenantRouting
import com.github.zzave.teambalance.api.domain.model.TeamMember
import com.github.zzave.teambalance.api.domain.model.UserId
import com.github.zzave.teambalance.api.domain.model.ShirtNumber
import com.github.zzave.teambalance.api.domain.port.TeamMemberRepository
import io.kotest.assertions.throwables.shouldThrow
import io.kotest.core.spec.style.FunSpec
import io.kotest.matchers.collections.shouldBeEmpty
import io.kotest.matchers.shouldBe
import java.time.Instant
import java.util.UUID

private class FakeTeamMemberRepository(private val roles: Map<Pair<TeamId, UserId>, Role>) : TeamMemberRepository {
    val writes = mutableListOf<String>()

    override fun findByTeamId(teamId: TeamId) = emptyList<TeamMember>()
    override fun findDisplayName(teamId: TeamId, memberId: MemberId): DisplayName? = null
    override fun findMembersByIds(teamId: TeamId, memberIds: Set<MemberId>) = emptyMap<MemberId, TeamMember>()
    override fun findRole(teamId: TeamId, userId: UserId): Role? = roles[teamId to userId]
    // A Member id that is not the Account id, one per Account.
    private val memberIds = mutableMapOf<UserId, MemberId>()
    fun memberOf(userId: UserId): MemberId = memberIds.getOrPut(userId) { MemberId.random() }

    override fun findFormerMemberIds(teamId: TeamId, memberIds: Set<MemberId>): Set<MemberId> = emptySet()
    override fun findRoleOfMember(teamId: TeamId, memberId: MemberId): Role? =
        memberIds.entries.firstOrNull { it.value == memberId }?.let { roles[teamId to it.key] }
    override fun findMemberId(teamId: TeamId, userId: UserId): MemberId? =
        roles[teamId to userId]?.let { memberOf(userId) }
    override fun findTenantRouting(teamId: TeamId, userId: UserId): TenantRouting? = null
    override fun findSoleTenantRouting(userId: UserId): TenantRouting? = null
    override fun addMember(teamId: TeamId, userId: UserId, role: Role) {
        writes += "addMember"
    }
    override fun unlinkAccount(teamId: TeamId, memberId: MemberId): UserId? = error("not used")
    override fun linkAccount(teamId: TeamId, memberId: MemberId, userId: UserId) = error("not used")
    override fun addAccountlessMember(
        teamId: TeamId,
        memberId: MemberId,
        displayName: DisplayName,
        positionId: PositionId?,
        shirtNumber: ShirtNumber?,
    ) = error("not used")

    override fun updateRole(teamId: TeamId, memberId: MemberId, role: Role) {
        writes += "updateRole"
    }
    override fun deactivate(teamId: TeamId, memberId: MemberId) {
        writes += "deactivate"
    }
    override fun assignPosition(teamId: TeamId, memberId: MemberId, positionId: PositionId?) = Unit
    override fun applyMemberEdit(
        teamId: TeamId,
        memberId: MemberId,
        displayName: DisplayName,
        role: Role?,
        positionId: PositionId?,
        shirtNumber: ShirtNumber?,
        markOnboardedAt: java.time.Instant?,
        ownAccount: UserId?,
    ) = Unit
    override fun markOnboarded(teamId: TeamId, memberId: MemberId, at: java.time.Instant) = Unit
    override fun countAdmins(teamId: TeamId): Int = 0
    override fun countByPosition(teamId: TeamId, positionId: PositionId): Int = 0
}

class AuthorizationServiceTest : FunSpec() {

    init {
        val teamId = TeamId(UUID.randomUUID())
        val otherTeamId = TeamId(UUID.randomUUID())
        val adminId = UserId.random()
        val memberId = UserId.random()
        val strangerId = UserId.random()

        val roster = FakeTeamMemberRepository(
            mapOf(
                (teamId to adminId) to Role.ADMIN,
                (teamId to memberId) to Role.USER,
            ),
        )
        val service = AuthorizationService(roster, FakeActAsGateway())

        val operator = UserId.random()
        val now = Instant.parse("2026-08-23T10:00:00Z")

        fun actingAs(team: TeamId, who: UserId = operator) =
            AuthorizationService(roster, FakeActAsGateway(grant = ActAs.enter(who, team, now)))

        test("isAdmin is true for a user with the ADMIN role on that team") {
            service.isAdmin(adminId, teamId) shouldBe true
        }

        test("isAdmin is false for a non-admin member of that team") {
            service.isAdmin(memberId, teamId) shouldBe false
        }

        test("isAdmin is false for a user with no team_members row for that team") {
            service.isAdmin(strangerId, teamId) shouldBe false
        }

        test("isAdmin is false for an admin of a different team (cross-team isolation)") {
            service.isAdmin(adminId, otherTeamId) shouldBe false
        }

        test("requireAdmin passes through silently for an admin") {
            service.requireAdmin(adminId, teamId)
        }

        test("requireAdmin throws NotTeamAdminException for a non-admin") {
            shouldThrow<NotTeamAdminException> {
                service.requireAdmin(memberId, teamId)
            }
        }

        test("isMember is true for any active member of that team, admin or not") {
            service.isMember(adminId, teamId) shouldBe true
            service.isMember(memberId, teamId) shouldBe true
        }

        test("isMember is false for a user with no membership on that team") {
            service.isMember(strangerId, teamId) shouldBe false
        }

        test("isMember is false for a member of a different team (cross-team isolation)") {
            service.isMember(memberId, otherTeamId) shouldBe false
        }

        test("requireMember passes through silently for a plain (non-admin) member") {
            service.requireMember(memberId, teamId)
        }

        test("requireMember throws NoTeamMembershipException for a non-member") {
            shouldThrow<NoTeamMembershipException> {
                service.requireMember(strangerId, teamId)
            }
        }

        // ADR-0024 §2. These are the two invariants the whole feature's safety rests on; each one
        // fails the moment someone "helpfully" turns act-as into a standing property.
        context("the Virtual Member a Platform Admin holds during Act-as") {
            test("an active grant synthesizes ADMIN for the team it names") {
                actingAs(teamId).isAdmin(operator, teamId) shouldBe true
                actingAs(teamId).isMember(operator, teamId) shouldBe true
                actingAs(teamId).requireAdmin(operator, teamId)
            }

            test("a grant on one team says nothing about another") {
                actingAs(teamId).isAdmin(operator, otherTeamId) shouldBe false
                shouldThrow<NotTeamAdminException> { actingAs(teamId).requireAdmin(operator, otherTeamId) }
            }

            // The keystone: without an ENTERED grant there is no synthesis at all. A platform admin
            // who has not entered is an ordinary teamless caller, whatever tenant the request is
            // routed to — otherwise act-as stops being a mode and becomes a property.
            test("no grant means no synthesis, however platform-admin the caller is") {
                service.isAdmin(operator, teamId) shouldBe false
                service.isMember(operator, teamId) shouldBe false
            }

            test("a grant belonging to someone else authorizes nobody") {
                val otherOperator = UserId.random()

                actingAs(teamId, who = otherOperator).isAdmin(operator, teamId) shouldBe false
            }

            test("the synthesis never touches team_members - no row is written, ever") {
                actingAs(teamId).requireAdmin(operator, teamId)

                roster.writes.shouldBeEmpty()
            }

            test("an existing member keeps their own role - the grant does not overwrite it") {
                actingAs(teamId).isAdmin(memberId, teamId) shouldBe false
                actingAs(teamId).isMember(memberId, teamId) shouldBe true
            }
        }

        context("requireRealMember") {
            test("passes for a Member id with a team_members row, whatever the role") {
                service.requireRealMember(roster.memberOf(memberId), teamId)
                service.requireRealMember(roster.memberOf(adminId), teamId)
            }

            test("throws MemberNotFoundException for a Member id with no team_members row") {
                shouldThrow<MemberNotFoundException> { service.requireRealMember(roster.memberOf(strangerId), teamId) }
            }

            test("an Account id is no Member id: passing it where a Member id is expected finds nobody") {
                shouldThrow<MemberNotFoundException> { service.requireRealMember(MemberId(memberId.value), teamId) }
            }

            test("a Member id of another team is no Member here") {
                shouldThrow<MemberNotFoundException> { service.requireRealMember(roster.memberOf(memberId), otherTeamId) }
            }

            test("is not satisfied by the Virtual Member of an Act-as grant for this user and team") {
                shouldThrow<MemberNotFoundException> { actingAs(teamId).requireRealMember(roster.memberOf(operator), teamId) }
                shouldThrow<MemberNotFoundException> { actingAs(teamId).requireRealMember(MemberId(operator.value), teamId) }
            }

            test("memberIdOf resolves the caller's own Member, and is null for an Act-as operator") {
                service.memberIdOf(memberId, teamId) shouldBe roster.memberOf(memberId)
                actingAs(teamId).memberIdOf(operator, teamId) shouldBe null
            }

            test("actorId is the Member id, and falls back to the Account id for an Act-as operator") {
                service.actorId(memberId, teamId) shouldBe roster.memberOf(memberId)
                actingAs(teamId).actorId(operator, teamId) shouldBe MemberId(operator.value)
            }
        }

        context("requireNotUnderActAs") {
            test("throws NotUnderActAsException while an Act-as grant is active") {
                shouldThrow<NotUnderActAsException> { actingAs(teamId).requireNotUnderActAs() }
            }

            test("passes when the request is not under Act-as") {
                service.requireNotUnderActAs()
            }
        }

        context("a grant that ran out") {
            val lapsed = AuthorizationService(roster, FakeActAsGateway(lapsed = ActAs.enter(operator, teamId, now)))

            test("authorizes nothing") {
                lapsed.isAdmin(operator, teamId) shouldBe false
                lapsed.isMember(operator, teamId) shouldBe false
            }

            test("is refused as ACT_AS_EXPIRED, not as a generic denial the frontend cannot read") {
                shouldThrow<ActAsExpiredException> { lapsed.requireAdmin(operator, teamId) }
                shouldThrow<ActAsExpiredException> { lapsed.requireMember(operator, teamId) }
            }

            // The lapse explains a refusal only for the caller it belongs to. Asking "is this member
            // an admin?" inside a lapsed request is an ordinary denial, and dressing it as a lapse
            // would send the frontend off to recover from something that never expired.
            test("does not turn a refusal about someone else into a lapse report") {
                shouldThrow<NotTeamAdminException> { lapsed.requireAdmin(memberId, teamId) }
            }
        }
    }
}
