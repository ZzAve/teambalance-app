package com.github.zzave.teambalance.api.infrastructure.persistence

import com.github.zzave.teambalance.api.TeamBalanceIT
import com.github.zzave.teambalance.api.domain.model.EncryptedToken
import com.github.zzave.teambalance.api.domain.model.Invitation
import com.github.zzave.teambalance.api.domain.model.Role
import com.github.zzave.teambalance.api.domain.model.TeamId
import com.github.zzave.teambalance.api.domain.model.TokenHash
import com.github.zzave.teambalance.api.domain.model.UserId
import com.github.zzave.teambalance.api.domain.port.InvitationRepository
import com.github.zzave.teambalance.api.infrastructure.multitenancy.TenantSchemaAdapter
import com.github.zzave.teambalance.api.interfaces.CalendarLinkFixture
import io.kotest.assertions.throwables.shouldThrow
import io.kotest.assertions.throwables.shouldThrow
import io.kotest.matchers.collections.shouldContainExactlyInAnyOrder
import io.kotest.matchers.shouldBe
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.dao.DataIntegrityViolationException
import org.springframework.jdbc.core.JdbcTemplate
import java.time.Instant
import java.time.temporal.ChronoUnit
import java.util.UUID
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicInteger

private val TEAM = TeamId(UUID.fromString(CalendarLinkFixture.ALPHA_TEAM))
private val ADMIN = UserId(UUID.fromString(CalendarLinkFixture.ALPHA_MEMBER))

/**
 * Every call here runs with no tenant set, as an invitation accept does for a user who has no team yet:
 * the `public.invitations` statements must work without a tenant schema, inside `@Transactional` too.
 */
class JooqInvitationRepositoryAdapterIT : TeamBalanceIT() {

    @Autowired
    lateinit var invitations: InvitationRepository

    @Autowired
    lateinit var jdbcTemplate: JdbcTemplate

    @Autowired
    lateinit var tenantSchemaAdapter: TenantSchemaAdapter

    init {
        beforeTest { CalendarLinkFixture.seed(jdbcTemplate, tenantSchemaAdapter) }

        afterTest { jdbcTemplate.update("DELETE FROM public.invitations WHERE team_id = ?::uuid", CalendarLinkFixture.ALPHA_TEAM) }

        test("a saved invitation reads back by hash and by id, including a consumed ADMIN link") {
            val spent = invitation(Role.ADMIN).copy(consumedAt = now().plusSeconds(1))
            invitations.save(spent)

            invitations.findByTokenHash(spent.tokenHash) shouldBe spent
            invitations.findById(spent.id) shouldBe spent
        }

        test("saving the same id twice fails instead of re-arming a spent link") {
            val spent = invitation(Role.ADMIN)
            invitations.save(spent)
            invitations.consume(spent.id, now())

            shouldThrow<DataIntegrityViolationException> { invitations.save(spent) }

            invitations.findActiveAdminByTeam(TEAM, now()) shouldBe null
        }

        test("a link without a recoverable token keeps it null") {
            val legacy = invitation(Role.USER).copy(encryptedToken = null)
            invitations.save(legacy)

            invitations.findById(legacy.id) shouldBe legacy
        }

        test("consuming a link in a transaction with no tenant works once, then never again") {
            val link = invitation(Role.ADMIN)
            invitations.save(link)

            invitations.consume(link.id, now()) shouldBe true
            invitations.consume(link.id, now()) shouldBe false
        }

        test("an ADMIN link revoked after it was read can no longer be consumed") {
            val link = invitation(Role.ADMIN)
            invitations.save(link)
            invitations.findById(link.id) shouldBe link

            invitations.expireActive(TEAM, Role.ADMIN, now())

            invitations.consume(link.id, now().plusSeconds(1)) shouldBe false
        }

        // A claim also has the unlinked-Member condition behind it, so this is the test that holds the consume condition.
        test("two claims of one link at the same moment grant once") {
            repeat(5) {
                val link = invitation(Role.USER)
                invitations.save(link)
                val grants = AtomicInteger()
                val start = CountDownLatch(1)
                val pool = Executors.newFixedThreadPool(2)

                val results = List(2) {
                    pool.submit<Boolean> {
                        start.await()
                        invitations.consumeAndGrant(link.id, now()) { grants.incrementAndGet() }
                    }
                }
                start.countDown()

                results.map { it.get() } shouldContainExactlyInAnyOrder listOf(true, false)
                grants.get() shouldBe 1
                pool.shutdown()
            }
        }

        test("a grant that fails leaves the link unspent") {
            val link = invitation(Role.USER)
            invitations.save(link)

            shouldThrow<IllegalStateException> { invitations.consumeAndGrant(link.id, now()) { error("refused") } }

            invitations.findById(link.id) shouldBe link
        }

        test("expiring one role leaves the other role's live link alone") {
            val user = invitation(Role.USER)
            val admin = invitation(Role.ADMIN)
            invitations.save(user)
            invitations.save(admin)

            invitations.expireActive(TEAM, Role.USER, now())

            invitations.findActiveByTeam(TEAM, now()) shouldBe null
            invitations.findActiveAdminByTeam(TEAM, now()) shouldBe admin
        }

        test("rotating replaces the live link of that role with the new one") {
            invitations.save(invitation(Role.USER))
            val replacement = invitation(Role.USER)

            invitations.rotate(TEAM, replacement, now()) shouldBe replacement

            invitations.findActiveByTeam(TEAM, now()) shouldBe replacement
        }

        test("an ADMIN link that was consumed is no longer the active handover link") {
            val link = invitation(Role.ADMIN)
            invitations.save(link)
            invitations.consume(link.id, now())

            invitations.findActiveAdminByTeam(TEAM, now()) shouldBe null
        }
    }

    // Microsecond precision, because that is what the column stores.
    private fun now(): Instant = Instant.now().truncatedTo(ChronoUnit.MICROS)

    private fun invitation(role: Role) = Invitation(
        id = UUID.randomUUID(),
        teamId = TEAM,
        role = role,
        consumedAt = null,
        tokenHash = TokenHash.unsalted(UUID.randomUUID().toString()),
        encryptedToken = EncryptedToken("sealed-${UUID.randomUUID()}"),
        createdBy = ADMIN,
        expiresAt = now().plus(1, ChronoUnit.DAYS),
        createdAt = now(),
    )
}
