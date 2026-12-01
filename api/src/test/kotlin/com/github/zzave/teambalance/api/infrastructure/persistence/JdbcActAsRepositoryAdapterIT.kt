package com.github.zzave.teambalance.api.infrastructure.persistence

import com.github.zzave.teambalance.api.TeamBalanceIT
import com.github.zzave.teambalance.api.domain.model.ActAs
import com.github.zzave.teambalance.api.domain.model.TeamId
import com.github.zzave.teambalance.api.domain.model.UserId
import com.github.zzave.teambalance.api.domain.port.ActAsRepository
import com.github.zzave.teambalance.api.infrastructure.multitenancy.TenantSchemaAdapter
import com.github.zzave.teambalance.api.interfaces.CalendarLinkFixture
import io.kotest.matchers.nulls.shouldBeNull
import io.kotest.matchers.shouldBe
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.jdbc.core.JdbcTemplate
import java.time.Duration
import java.time.Instant
import java.time.temporal.ChronoUnit
import java.util.UUID

/**
 * The Active → exited transition lives in conditional UPDATEs; these tests replay the interleaving
 * where a request read the open row before an exit committed, then slides its stale copy afterwards.
 */
class JdbcActAsRepositoryAdapterIT : TeamBalanceIT() {

    @Autowired
    lateinit var episodes: ActAsRepository

    @Autowired
    lateinit var jdbcTemplate: JdbcTemplate

    @Autowired
    lateinit var tenantSchemaAdapter: TenantSchemaAdapter

    private val operator = UserId(UUID.fromString(CalendarLinkFixture.ALPHA_MEMBER))
    private val alpha = TeamId(UUID.fromString(CalendarLinkFixture.ALPHA_TEAM))
    private val beta = TeamId(UUID.fromString(CalendarLinkFixture.BETA_TEAM))

    // Postgres keeps microseconds; truncating keeps the read-back comparable with what was written.
    private val start = Instant.now().truncatedTo(ChronoUnit.MILLIS)

    init {
        beforeTest {
            CalendarLinkFixture.seed(jdbcTemplate, tenantSchemaAdapter)
            jdbcTemplate.update("DELETE FROM public.act_as_sessions WHERE created_by = ?", operator.value)
        }

        test("a stale slide after an exit does not reopen the episode") {
            val grant = ActAs.enter(userId = operator, teamId = alpha, now = start)
            episodes.enter(grant)
            val staleRead = episodes.findOpenFor(operator)!!
            val exitedAt = start.plus(Duration.ofMinutes(5))

            episodes.exit(grant.id, exitedAt) shouldBe true
            episodes.slide(staleRead.slidTo(start.plus(Duration.ofMinutes(6)))) shouldBe false

            episodes.findOpenFor(operator).shouldBeNull()
            val row = episodes.findForTeam(alpha).single { it.userId == operator }
            row.exitedAt shouldBe exitedAt
            row.expiresAt shouldBe grant.expiresAt
        }

        test("a stale slide after exit-then-enter-elsewhere leaves the new episode the only open one") {
            val first = ActAs.enter(userId = operator, teamId = alpha, now = start)
            episodes.enter(first)
            val staleRead = episodes.findOpenFor(operator)!!
            episodes.exit(first.id, start.plus(Duration.ofMinutes(5)))
            val second = ActAs.enter(userId = operator, teamId = beta, now = start.plus(Duration.ofMinutes(5)))
            episodes.enter(second)

            episodes.slide(staleRead.slidTo(start.plus(Duration.ofMinutes(6)))) shouldBe false

            episodes.findOpenFor(operator)?.id shouldBe second.id
        }

        test("an open episode slides; an exited one cannot be exited twice") {
            val grant = ActAs.enter(userId = operator, teamId = alpha, now = start)
            episodes.enter(grant)
            val later = start.plus(Duration.ofMinutes(30))

            episodes.slide(grant.slidTo(later)) shouldBe true
            episodes.findOpenFor(operator)?.expiresAt shouldBe later.plus(ActAs.ACT_AS_TTL)

            episodes.exit(grant.id, later) shouldBe true
            episodes.exit(grant.id, later.plusSeconds(1)) shouldBe false
            episodes.findForTeam(alpha).single { it.userId == operator }.exitedAt shouldBe later
        }
    }
}
