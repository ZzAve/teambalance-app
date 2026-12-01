package com.github.zzave.teambalance.api.infrastructure.persistence

import com.github.zzave.teambalance.api.TeamBalanceIT
import com.github.zzave.teambalance.api.domain.model.FeedMatch
import com.github.zzave.teambalance.api.domain.model.MatchCode
import com.github.zzave.teambalance.api.domain.model.MatchLink
import com.github.zzave.teambalance.api.domain.model.NevoboFeedUrl
import com.github.zzave.teambalance.api.domain.model.NevoboTeamName
import com.github.zzave.teambalance.api.domain.model.SchemaName
import com.github.zzave.teambalance.api.domain.model.TeamId
import com.github.zzave.teambalance.api.domain.model.TenantRouting
import com.github.zzave.teambalance.api.domain.port.MatchFeedRepository
import com.github.zzave.teambalance.api.domain.port.TenantScopeGateway
import com.github.zzave.teambalance.api.infrastructure.multitenancy.TenantSchemaAdapter
import com.github.zzave.teambalance.api.interfaces.CalendarLinkFixture
import io.kotest.matchers.shouldBe
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.jdbc.core.JdbcTemplate
import java.time.Instant
import java.util.UUID

private val ROUTING = TenantRouting(
    TeamId(UUID.fromString(CalendarLinkFixture.ALPHA_TEAM)),
    SchemaName(CalendarLinkFixture.ALPHA_SCHEMA),
)
private val OLD_FEED = NevoboFeedUrl("https://api.nevobo.nl/export/poule/regio-west/regio-west-h2j-12/programma.rss")
private val NEW_FEED = NevoboFeedUrl("https://api.nevobo.nl/export/poule/regio-west/regio-west-h2j-13/programma.rss")
private val TEAM = NevoboTeamName("Alpha HS 1")
private val CHECKED_AT = Instant.parse("2050-01-01T12:00:00Z")

/** A scheduled check reads the feed outside any transaction; these interleave an admin's change with it. */
class JooqMatchFeedRepositoryAdapterIT : TeamBalanceIT() {

    @Autowired
    lateinit var feeds: MatchFeedRepository

    @Autowired
    lateinit var tenants: TenantScopeGateway

    @Autowired
    lateinit var jdbcTemplate: JdbcTemplate

    @Autowired
    lateinit var tenantSchemaAdapter: TenantSchemaAdapter

    init {
        beforeTest {
            CalendarLinkFixture.seed(jdbcTemplate, tenantSchemaAdapter)
            tenants.within(ROUTING) { feeds.delete() }
        }

        test("a check of the old feed does not overwrite the matches of a feed set while it ran") {
            tenants.within(ROUTING) { feeds.save(OLD_FEED, TEAM, listOf(match("OLD")), CHECKED_AT) }
            val checked = tenants.within(ROUTING) { feeds.find() }!!.url
            tenants.within(ROUTING) { feeds.save(NEW_FEED, TEAM, listOf(match("NEW")), CHECKED_AT) }

            tenants.within(ROUTING) { feeds.recordSuccess(checked, listOf(match("STALE"))) } shouldBe false

            tenants.within(ROUTING) { feeds.matches() }.map { it.code.value } shouldBe listOf("NEW")
        }

        test("a check of a feed removed while it ran stores no matches") {
            tenants.within(ROUTING) { feeds.save(OLD_FEED, TEAM, listOf(match("OLD")), CHECKED_AT) }
            val checked = tenants.within(ROUTING) { feeds.find() }!!.url
            tenants.within(ROUTING) { feeds.delete() }

            tenants.within(ROUTING) { feeds.recordSuccess(checked, listOf(match("STALE"))) } shouldBe false

            tenants.within(ROUTING) { feeds.matches() } shouldBe emptyList()
        }

        test("a check of the feed that is still set replaces its matches") {
            tenants.within(ROUTING) { feeds.save(OLD_FEED, TEAM, listOf(match("OLD")), CHECKED_AT) }

            tenants.within(ROUTING) { feeds.recordSuccess(OLD_FEED, listOf(match("FRESH"))) } shouldBe true

            tenants.within(ROUTING) { feeds.matches() }.map { it.code.value } shouldBe listOf("FRESH")
        }

        test("a failed check of the old feed does not mark the new feed as failed") {
            tenants.within(ROUTING) { feeds.save(NEW_FEED, TEAM, listOf(match("NEW")), CHECKED_AT) }

            tenants.within(ROUTING) { feeds.recordFailure(OLD_FEED) }

            tenants.within(ROUTING) { feeds.find() }!!.lastCheckFailed shouldBe false
        }
    }

    private fun match(code: String) = FeedMatch(
        code = MatchCode(code),
        link = MatchLink("https://api.nevobo.nl/permalink/wedstrijd/$code"),
        startTime = Instant.parse("2050-03-01T19:30:00Z"),
        homeTeam = TEAM,
        awayTeam = NevoboTeamName("Bravo HS 2"),
        venue = null,
    )
}
