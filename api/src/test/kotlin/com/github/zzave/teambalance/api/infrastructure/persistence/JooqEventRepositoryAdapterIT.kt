package com.github.zzave.teambalance.api.infrastructure.persistence

import com.github.zzave.teambalance.api.TeamBalanceIT
import com.github.zzave.teambalance.api.domain.exception.EventNotFoundException
import com.github.zzave.teambalance.api.domain.model.EventId
import com.github.zzave.teambalance.api.domain.model.EventTitle
import com.github.zzave.teambalance.api.domain.model.SchemaName
import com.github.zzave.teambalance.api.domain.model.TeamId
import com.github.zzave.teambalance.api.domain.model.TenantRouting
import com.github.zzave.teambalance.api.domain.port.EventRepository
import com.github.zzave.teambalance.api.domain.port.TenantScopeGateway
import com.github.zzave.teambalance.api.infrastructure.multitenancy.TenantSchemaAdapter
import com.github.zzave.teambalance.api.interfaces.CalendarLinkFixture
import io.kotest.assertions.throwables.shouldThrow
import io.kotest.matchers.shouldBe
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.jdbc.core.JdbcTemplate
import java.util.UUID

private val ROUTING = TenantRouting(
    TeamId(UUID.fromString(CalendarLinkFixture.ALPHA_TEAM)),
    SchemaName(CalendarLinkFixture.ALPHA_SCHEMA),
)
private val TRAINING = EventId(UUID.fromString(CalendarLinkFixture.TRAINING_ID))

class JooqEventRepositoryAdapterIT : TeamBalanceIT() {

    @Autowired
    lateinit var events: EventRepository

    @Autowired
    lateinit var tenants: TenantScopeGateway

    @Autowired
    lateinit var jdbcTemplate: JdbcTemplate

    @Autowired
    lateinit var tenantSchemaAdapter: TenantSchemaAdapter

    init {
        beforeTest { CalendarLinkFixture.seed(jdbcTemplate, tenantSchemaAdapter) }

        test("updating an existing event rewrites it in place") {
            val read = tenants.within(ROUTING) { events.findById(TRAINING) }!!
            val edited = read.copy(title = EventTitle("Renamed"))

            tenants.within(ROUTING) { events.updateAll(listOf(edited)) }

            tenants.within(ROUTING) { events.findById(TRAINING) } shouldBe edited
        }

        test("an edit of an event deleted after it was read fails and does not bring the event back") {
            val read = tenants.within(ROUTING) { events.findById(TRAINING) }!!
            tenants.within(ROUTING) { events.deleteById(TRAINING) }

            shouldThrow<EventNotFoundException> {
                tenants.within(ROUTING) { events.updateAll(listOf(read.copy(title = EventTitle("Renamed")))) }
            }

            tenants.within(ROUTING) { events.findById(TRAINING) } shouldBe null
        }

        // The existing event comes first, so its UPDATE has run when the missing one throws: only the
        // adapter's transaction keeps that first write from landing.
        test("a batch edit with one missing event writes none of the others") {
            val read = tenants.within(ROUTING) { events.findById(TRAINING) }!!
            val missing = read.copy(id = EventId(UUID.randomUUID()), title = EventTitle("Gone"))

            shouldThrow<EventNotFoundException> {
                tenants.within(ROUTING) { events.updateAll(listOf(read.copy(title = EventTitle("Renamed")), missing)) }
            }

            tenants.within(ROUTING) { events.findById(TRAINING) } shouldBe read
        }
    }
}
