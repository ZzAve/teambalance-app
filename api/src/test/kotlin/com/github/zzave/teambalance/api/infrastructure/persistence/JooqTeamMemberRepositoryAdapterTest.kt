package com.github.zzave.teambalance.api.infrastructure.persistence

import com.github.zzave.teambalance.api.TeamBalanceIT
import com.github.zzave.teambalance.api.domain.exception.LastAdminException
import com.github.zzave.teambalance.api.domain.model.DisplayName
import com.github.zzave.teambalance.api.domain.model.MemberId
import com.github.zzave.teambalance.api.domain.model.Role
import com.github.zzave.teambalance.api.domain.model.ShirtNumber
import com.github.zzave.teambalance.api.domain.model.TeamId
import com.github.zzave.teambalance.api.domain.model.UserId
import com.github.zzave.teambalance.api.domain.port.TeamMemberRepository
import com.github.zzave.teambalance.api.infrastructure.multitenancy.TenantContext
import com.github.zzave.teambalance.api.infrastructure.multitenancy.TenantSchemaAdapter
import com.github.zzave.teambalance.api.infrastructure.persistence.jooq.public_.Tables.TEAM_MEMBERS
import io.kotest.assertions.throwables.shouldThrow
import io.kotest.matchers.shouldBe
import io.kotest.matchers.types.shouldBeInstanceOf
import org.jooq.ExecuteContext
import org.jooq.impl.QOM
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.transaction.PlatformTransactionManager
import java.time.Instant
import java.util.UUID
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean

class JooqTeamMemberRepositoryAdapterTest : TeamBalanceIT() {

    @Autowired
    lateinit var teamMemberRepository: TeamMemberRepository

    @Autowired
    lateinit var jdbcTemplate: JdbcTemplate

    @Autowired
    lateinit var transactionManager: PlatformTransactionManager

    @Autowired
    lateinit var tenantSchemaAdapter: TenantSchemaAdapter

    @Autowired
    lateinit var sqlFaultInjector: SqlFaultInjector

    init {
        // seedMember routes this thread to the seeded team; a later spec on the same thread must not inherit it.
        afterTest { TenantContext.clear() }
        test("findRole returns the mapped Role for an active member") {
            val (teamId, userId) = seedMember(role = "ADMIN", active = true)
            teamMemberRepository.findRole(teamId, userId) shouldBe Role.ADMIN
        }

        test("findRole returns null for a deactivated admin (active = false)") {
            val (teamId, userId) = seedMember(role = "ADMIN", active = false)
            teamMemberRepository.findRole(teamId, userId) shouldBe null
        }

        test("updateRole persists a new role for the member") {
            val (teamId, userId) = seedMember(role = "USER", active = true)
            teamMemberRepository.updateRole(teamId, memberOf(teamId, userId), Role.ADMIN)
            teamMemberRepository.findRole(teamId, userId) shouldBe Role.ADMIN
        }

        test("deactivate flips active to false so the member drops from findRole and findByTeamId") {
            val (teamId, userId) = seedMember(role = "ADMIN", active = true)
            seedMemberOnTeam(teamId, role = "ADMIN", active = true) // the last admin cannot leave
            teamMemberRepository.deactivate(teamId, memberOf(teamId, userId))
            teamMemberRepository.findRole(teamId, userId) shouldBe null
            teamMemberRepository.findByTeamId(teamId).any { it.memberId == memberOf(teamId, userId) } shouldBe false
        }

        test("countAdmins counts only active ADMIN members of the team") {
            val (teamId, _) = seedMember(role = "ADMIN", active = true)
            seedMemberOnTeam(teamId, role = "USER", active = true)
            seedMemberOnTeam(teamId, role = "ADMIN", active = false)
            teamMemberRepository.countAdmins(teamId) shouldBe 1
        }

        test("markOnboarded stamps onboarded_at so the member maps to onboarded=true") {
            val (teamId, userId) = seedMember(role = "USER", active = true)
            teamMemberRepository.findByTeamId(teamId).first { it.memberId == memberOf(teamId, userId) }.onboarded shouldBe false
            teamMemberRepository.markOnboarded(teamId, memberOf(teamId, userId), Instant.parse("2026-07-22T10:00:00Z"))
            teamMemberRepository.findByTeamId(teamId).first { it.memberId == memberOf(teamId, userId) }.onboarded shouldBe true
        }

        // The membership predicate IS the authorization, so only a real database proves these.
        test("findTenantRouting resolves schema and team id together for a member of that team") {
            val (teamId, userId) = seedMember(role = "USER", active = true)
            val routing = teamMemberRepository.findTenantRouting(teamId, userId)
            routing?.teamId shouldBe teamId
            routing?.schemaName?.value shouldBe schemaNameOf(teamId)
        }

        test("findTenantRouting is null for a team the user is not a member of") {
            val (teamId, _) = seedMember(role = "USER", active = true)
            val (_, stranger) = seedMember(role = "USER", active = true)
            teamMemberRepository.findTenantRouting(teamId, stranger) shouldBe null
        }

        test("findTenantRouting is null once the membership is deactivated") {
            val (teamId, userId) = seedMember(role = "USER", active = true)
            teamMemberRepository.deactivate(teamId, memberOf(teamId, userId))
            teamMemberRepository.findTenantRouting(teamId, userId) shouldBe null
        }

        test("findSoleTenantRouting resolves the only team a user belongs to") {
            val (teamId, userId) = seedMember(role = "USER", active = true)
            teamMemberRepository.findSoleTenantRouting(userId)?.teamId shouldBe teamId
        }

        test("findSoleTenantRouting is null once the user belongs to two teams") {
            val (_, userId) = seedMember(role = "USER", active = true)
            val (second, _) = seedMember(role = "USER", active = true)
            teamMemberRepository.addMember(second, userId)

            teamMemberRepository.findSoleTenantRouting(userId) shouldBe null
        }

        test("findMembersByIds returns the role of the requested team for an Account that is a Member of two teams") {
            val (teamA, userId) = seedMember(role = "ADMIN", active = true)
            val (teamB, _) = seedMember(role = "USER", active = true)
            teamMemberRepository.addMember(teamB, userId)
            TenantContext.set(schemaNameOf(teamA))
            val memberInA = memberOf(teamA, userId)

            val members = teamMemberRepository.findMembersByIds(teamA, setOf(memberInA, memberOf(teamB, userId)))

            // The Member of the other team is no Member of this one, so only one comes back.
            members.size shouldBe 1
            members.getValue(memberInA).permission shouldBe Role.ADMIN
            members.getValue(memberInA).accountId shouldBe userId
            (memberInA.value == userId.value) shouldBe false
            (memberOf(teamA, userId) == memberOf(teamB, userId)) shouldBe false
        }

        test("findMemberId is the Member of the Account in that team, and null for another team, a stranger or a removed Member") {
            val (teamId, userId) = seedMember(role = "USER", active = true)
            val (otherTeam, _) = seedMember(role = "USER", active = true)
            teamMemberRepository.findMemberId(teamId, userId) shouldBe memberOf(teamId, userId)
            teamMemberRepository.findMemberId(otherTeam, userId) shouldBe null
            teamMemberRepository.findMemberId(teamId, UserId.random()) shouldBe null
            teamMemberRepository.deactivate(teamId, memberOf(teamId, userId))
            teamMemberRepository.findMemberId(teamId, userId) shouldBe null
        }

        test("findRoleOfMember filters on the team, and an Account id is no Member id") {
            val (teamId, userId) = seedMember(role = "ADMIN", active = true)
            val (otherTeam, _) = seedMember(role = "USER", active = true)
            teamMemberRepository.findRoleOfMember(teamId, memberOf(teamId, userId)) shouldBe Role.ADMIN
            teamMemberRepository.findRoleOfMember(otherTeam, memberOf(teamId, userId)) shouldBe null
            teamMemberRepository.findRoleOfMember(teamId, MemberId(userId.value)) shouldBe null
        }

        test("findDisplayName filters on the team") {
            val (teamId, userId) = seedMember(role = "USER", active = true)
            val (otherTeam, _) = seedMember(role = "USER", active = true)
            teamMemberRepository.findDisplayName(teamId, memberOf(teamId, userId)) shouldBe DisplayName("Test Member")
            teamMemberRepository.findDisplayName(otherTeam, memberOf(teamId, userId)) shouldBe null
        }

        test("findSoleTenantRouting is null for a user with no team at all") {
            teamMemberRepository.findSoleTenantRouting(UserId(seedUser())) shouldBe null
        }

        // (team_id, user_id) is UNIQUE and a removed member keeps a deactivated row, so an INSERT
        // cannot re-join them.
        test("addMember re-joins a previously removed member by reactivating their row") {
            val (teamId, userId) = seedMember(role = "USER", active = true)
            teamMemberRepository.deactivate(teamId, memberOf(teamId, userId))
            teamMemberRepository.findRole(teamId, userId) shouldBe null

            teamMemberRepository.addMember(teamId, userId)

            teamMemberRepository.findRole(teamId, userId) shouldBe Role.USER
            teamMemberRepository.findTenantRouting(teamId, userId)?.teamId shouldBe teamId
        }

        test("a removed admin re-joins as a plain USER, not as an admin") {
            val (teamId, userId) = seedMember(role = "ADMIN", active = true)
            seedMemberOnTeam(teamId, role = "ADMIN", active = true) // the last admin cannot leave
            teamMemberRepository.deactivate(teamId, memberOf(teamId, userId))

            teamMemberRepository.addMember(teamId, userId)

            teamMemberRepository.findRole(teamId, userId) shouldBe Role.USER
        }

        test("applyMemberEdit stores the shirt number and findByTeamId reads it back") {
            val (teamId, userId) = seedMember(role = "USER", active = true)
            editShirtNumber(teamId, userId, ShirtNumber(112))
            shirtNumberOf(teamId, userId) shouldBe ShirtNumber(112)
        }

        test("assignPosition keeps the member's shirt number") {
            val (teamId, userId) = seedMember(role = "USER", active = true)
            editShirtNumber(teamId, userId, ShirtNumber(7))
            teamMemberRepository.assignPosition(teamId, memberOf(teamId, userId), null)
            shirtNumberOf(teamId, userId) shouldBe ShirtNumber(7)
        }

        test("a member who leaves and re-joins has no shirt number") {
            val (teamId, userId) = seedMember(role = "USER", active = true)
            editShirtNumber(teamId, userId, ShirtNumber(7))
            teamMemberRepository.deactivate(teamId, memberOf(teamId, userId))
            teamMemberRepository.addMember(teamId, userId)
            shirtNumberOf(teamId, userId) shouldBe null
        }

        test("addMember leaves an existing active member untouched, role and all") {
            val (teamId, userId) = seedMember(role = "ADMIN", active = true)

            teamMemberRepository.addMember(teamId, userId)

            teamMemberRepository.findRole(teamId, userId) shouldBe Role.ADMIN
        }

        test("addMember keeps ADMIN when a USER invite is accepted by a current admin") {
            val (teamId, userId) = seedMember(role = "ADMIN", active = true)

            teamMemberRepository.addMember(teamId, userId, Role.USER)

            teamMemberRepository.findRole(teamId, userId) shouldBe Role.ADMIN
        }

        test("a removed member ends as ADMIN when the ADMIN accept follows the USER accept") {
            val (teamId, userId) = seedRemovedMember()

            teamMemberRepository.addMember(teamId, userId, Role.USER)
            teamMemberRepository.addMember(teamId, userId, Role.ADMIN)

            teamMemberRepository.findRole(teamId, userId) shouldBe Role.ADMIN
        }

        test("a removed member ends as ADMIN when the USER accept follows the ADMIN accept") {
            val (teamId, userId) = seedRemovedMember()

            teamMemberRepository.addMember(teamId, userId, Role.ADMIN)
            teamMemberRepository.addMember(teamId, userId, Role.USER)

            teamMemberRepository.findRole(teamId, userId) shouldBe Role.ADMIN
        }

        // The ADMIN accept is held before its first team_members write while a USER accept commits.
        test("a removed member ends as ADMIN when the USER accept commits during the ADMIN accept") {
            val (teamId, userId) = seedRemovedMember()
            val adminAcceptName = "admin-accept"
            val adminReachedWrite = CountDownLatch(1)
            val userAccepted = CountDownLatch(1)
            val held = AtomicBoolean(false)
            val pool = Executors.newSingleThreadExecutor { Thread(it, adminAcceptName) }

            sqlFaultInjector.hookWhile({ ctx ->
                if (Thread.currentThread().name == adminAcceptName && ctx.writesTeamMembers() && held.compareAndSet(false, true)) {
                    adminReachedWrite.countDown()
                    userAccepted.await(30, TimeUnit.SECONDS)
                }
            }) {
                try {
                    val adminAccept = pool.submit { teamMemberRepository.addMember(teamId, userId, Role.ADMIN) }
                    adminReachedWrite.await(30, TimeUnit.SECONDS) shouldBe true
                    teamMemberRepository.addMember(teamId, userId, Role.USER)
                    userAccepted.countDown()
                    adminAccept.get(30, TimeUnit.SECONDS)
                } finally {
                    userAccepted.countDown()
                    pool.shutdownNow()
                }
            }

            teamMemberRepository.findRole(teamId, userId) shouldBe Role.ADMIN
        }

        test("concurrent addMember for the same user and team adds one membership and no failure") {
            val (teamId, _) = seedMember(role = "USER", active = true)
            val newcomer = UserId(seedUser())
            val acceptors = 10
            val ready = CountDownLatch(acceptors)
            val go = CountDownLatch(1)
            val pool = Executors.newFixedThreadPool(acceptors)
            val results = (1..acceptors).map {
                pool.submit {
                    ready.countDown()
                    go.await()
                    teamMemberRepository.addMember(teamId, newcomer)
                }
            }
            ready.await()
            go.countDown()
            results.forEach { it.get(30, TimeUnit.SECONDS) }
            pool.shutdown()

            jdbcTemplate.queryForObject(
                "SELECT count(*) FROM public.team_members WHERE team_id = ? AND user_id = ?",
                Int::class.java, teamId.value, newcomer.value,
            ) shouldBe 1
        }

        test("deactivate refuses to remove the team's last admin") {
            val (teamId, adminId) = seedMember(role = "ADMIN", active = true)
            shouldThrow<LastAdminException> { teamMemberRepository.deactivate(teamId, memberOf(teamId, adminId)) }
            teamMemberRepository.countAdmins(teamId) shouldBe 1
        }

        test("applyMemberEdit refuses to demote the team's last admin") {
            val (teamId, adminId) = seedMember(role = "ADMIN", active = true)
            shouldThrow<LastAdminException> { editRole(teamId, adminId, Role.USER) }
            teamMemberRepository.findRole(teamId, adminId) shouldBe Role.ADMIN
        }

        // Two admins remove/demote each other at the same time: the second waits for the first and then fails.
        test("two admins removing and demoting each other concurrently leave one admin") {
            val (teamId, adminA) = seedMember(role = "ADMIN", active = true)
            val adminB = seedMemberOnTeam(teamId, role = "ADMIN", active = true)

            val failure = runSecondWhileFirstHoldsLocks(
                transactionManager,
                { teamMemberRepository.deactivate(teamId, memberOf(teamId, adminA)) },
                { editRole(teamId, adminB, Role.USER) },
            )

            failure.shouldBeInstanceOf<LastAdminException>()
            teamMemberRepository.countAdmins(teamId) shouldBe 1
        }

        // Onboarding passes no role, so a promotion committed meanwhile is not written back.
        test("applyMemberEdit with a null role leaves the member's role untouched") {
            val (teamId, userId) = seedMember(role = "ADMIN", active = true)
            editRole(teamId, userId, role = null)
            teamMemberRepository.findRole(teamId, userId) shouldBe Role.ADMIN
        }
    }

    private fun seedRemovedMember(): Pair<TeamId, UserId> {
        val (teamId, userId) = seedMember(role = "USER", active = true)
        teamMemberRepository.deactivate(teamId, memberOf(teamId, userId))
        return teamId to userId
    }

    private fun ExecuteContext.writesTeamMembers(): Boolean =
        (query() as? QOM.Insert<*>)?.`$into`() == TEAM_MEMBERS || (query() as? QOM.Update<*>)?.`$table`() == TEAM_MEMBERS

    private fun memberOf(teamId: TeamId, userId: UserId): MemberId =
        MemberId(
            jdbcTemplate.queryForObject(
                "SELECT id FROM public.team_members WHERE team_id = ? AND user_id = ?",
                UUID::class.java, teamId.value, userId.value,
            )!!,
        )

    private fun editShirtNumber(teamId: TeamId, userId: UserId, shirtNumber: ShirtNumber) =
        teamMemberRepository.applyMemberEdit(
            teamId = teamId,
            memberId = memberOf(teamId, userId),
            displayName = DisplayName("Test Member"),
            role = Role.USER,
            positionId = null,
            shirtNumber = shirtNumber,
        )

    private fun editRole(teamId: TeamId, userId: UserId, role: Role?) =
        teamMemberRepository.applyMemberEdit(
            teamId = teamId,
            memberId = memberOf(teamId, userId),
            displayName = DisplayName("Test Member"),
            role = role,
            positionId = null,
            shirtNumber = null,
        )

    private fun shirtNumberOf(teamId: TeamId, userId: UserId) =
        teamMemberRepository.findByTeamId(teamId).first { it.memberId == memberOf(teamId, userId) }.shirtNumber

    private fun schemaNameOf(teamId: TeamId) = "team_${teamId.value.toString().replace("-", "")}"

    private fun seedMember(role: String, active: Boolean): Pair<TeamId, UserId> {
        tenantSchemaAdapter.provisionPlatformSchema()
        val teamId = TeamId(UUID.randomUUID())
        val schemaName = schemaNameOf(teamId)
        jdbcTemplate.update(
            "INSERT INTO public.teams (id, name, slug, schema_name) VALUES (?, ?, ?, ?)",
            teamId.value, "Test Team", "test-team-$teamId", schemaName,
        )
        // Since ADR-0026 the member summary reads the tenant's positions, so findByTeamId needs a
        // provisioned schema AND a routed connection — unrouted, the transaction fails closed and the
        // unqualified join fails loudly, which is the intended behaviour rather than a test quirk.
        tenantSchemaAdapter.provisionTenantSchema(schemaName)
        TenantContext.set(schemaName)
        val userId = seedMemberOnTeam(teamId, role, active)
        return teamId to userId
    }

    private fun seedUser(): UUID {
        tenantSchemaAdapter.provisionPlatformSchema()
        val userId = UUID.randomUUID()
        jdbcTemplate.update(
            "INSERT INTO public.users (id, email, display_name) VALUES (?, ?, ?)",
            userId, "member-$userId@test.com", "Test Member",
        )
        return userId
    }

    private fun seedMemberOnTeam(teamId: TeamId, role: String, active: Boolean): UserId {
        val userId = UserId(seedUser())
        jdbcTemplate.update(
            "INSERT INTO public.team_members (team_id, user_id, role, active) VALUES (?, ?, ?, ?)",
            teamId.value, userId.value, role, active,
        )
        return userId
    }
}
