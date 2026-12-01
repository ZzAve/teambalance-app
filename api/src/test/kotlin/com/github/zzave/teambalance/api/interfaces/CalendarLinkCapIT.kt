package com.github.zzave.teambalance.api.interfaces

import com.github.zzave.teambalance.api.domain.model.TeamId
import com.github.zzave.teambalance.api.TeamBalanceIT
import com.github.zzave.teambalance.api.application.CalendarLinkTokens
import com.github.zzave.teambalance.api.domain.model.CalendarLink
import com.github.zzave.teambalance.api.domain.model.CalendarLinkId
import com.github.zzave.teambalance.api.domain.model.UserId
import com.github.zzave.teambalance.api.domain.port.CalendarLinkRepository
import com.github.zzave.teambalance.api.infrastructure.multitenancy.TenantContext
import com.github.zzave.teambalance.api.infrastructure.multitenancy.TenantSchemaAdapter
import com.github.zzave.teambalance.api.interfaces.CalendarLinkFixture.ALPHA_MEMBER
import com.github.zzave.teambalance.api.interfaces.CalendarLinkFixture.ALPHA_SCHEMA
import io.kotest.matchers.shouldBe
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.jdbc.core.JdbcTemplate
import java.time.Instant
import java.util.UUID
import java.util.concurrent.CountDownLatch
import java.util.concurrent.atomic.AtomicInteger

private const val CONTENDERS = 8

class CalendarLinkCapIT : TeamBalanceIT() {

    @Autowired
    lateinit var calendarLinkRepository: CalendarLinkRepository

    @Autowired
    lateinit var calendarLinkTokens: CalendarLinkTokens

    @Autowired
    lateinit var jdbcTemplate: JdbcTemplate

    @Autowired
    lateinit var tenantSchemaAdapter: TenantSchemaAdapter

    init {
        beforeTest { CalendarLinkFixture.seed(jdbcTemplate, tenantSchemaAdapter) }

        test("eight simultaneous creates for one member leave exactly three links") {
            val accepted = raceToCreate(CONTENDERS)

            accepted shouldBe CalendarLink.MAX_PER_MEMBER
            storedCount() shouldBe CalendarLink.MAX_PER_MEMBER.toLong()
        }

        test("the cap holds across a second race, and a delete frees exactly one slot") {
            raceToCreate(CONTENDERS) shouldBe CalendarLink.MAX_PER_MEMBER
            raceToCreate(CONTENDERS) shouldBe 0

            val victim = inTenant { calendarLinkRepository.findByUser(member()).first().id }
            inTenant { calendarLinkRepository.deleteOwned(victim, member()) } shouldBe true

            raceToCreate(CONTENDERS) shouldBe 1
            storedCount() shouldBe CalendarLink.MAX_PER_MEMBER.toLong()
        }
    }

    private fun raceToCreate(contenders: Int): Int {
        val accepted = AtomicInteger()
        val start = CountDownLatch(1)
        TenantContext.set(ALPHA_SCHEMA)
        val threads = try {
            (1..contenders).map {
                Thread {
                    start.await()
                    if (calendarLinkRepository.saveWithinCap(freshLink(), CalendarLink.MAX_PER_MEMBER)) {
                        accepted.incrementAndGet()
                    }
                }.apply { start() }
            }
        } finally {
            TenantContext.clear()
        }
        start.countDown()
        threads.forEach { it.join() }
        return accepted.get()
    }

    private fun freshLink(): CalendarLink {
        val token = calendarLinkTokens.mint()
        val now = Instant.now()
        val id = CalendarLinkId.random()
        return CalendarLink(
            id = id,
            userId = member(),
            tokenHash = calendarLinkTokens.hash(token.value),
            encryptedToken = calendarLinkTokens.conceal(token, TeamId(UUID.randomUUID()), id),
            label = null,
            createdAt = now,
            expiresAt = now.plus(CalendarLink.TTL),
        )
    }

    private fun member() = UserId(UUID.fromString(ALPHA_MEMBER))

    private fun <T> inTenant(block: () -> T): T {
        TenantContext.set(ALPHA_SCHEMA)
        try {
            return block()
        } finally {
            TenantContext.clear()
        }
    }

    private fun storedCount(): Long =
        jdbcTemplate.queryForObject(
            "SELECT count(*) FROM $ALPHA_SCHEMA.calendar_links WHERE user_id = ?::uuid",
            Long::class.java,
            ALPHA_MEMBER,
        )!!
}
