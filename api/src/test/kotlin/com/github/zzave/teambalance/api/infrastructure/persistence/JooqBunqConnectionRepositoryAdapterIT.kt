package com.github.zzave.teambalance.api.infrastructure.persistence

import com.github.zzave.teambalance.api.TeamBalanceIT
import com.github.zzave.teambalance.api.domain.model.BunqAccountId
import com.github.zzave.teambalance.api.domain.model.MemberId
import com.github.zzave.teambalance.api.domain.model.BunqConnection
import com.github.zzave.teambalance.api.domain.model.EncryptedToken
import com.github.zzave.teambalance.api.domain.model.SchemaName
import com.github.zzave.teambalance.api.domain.model.TeamId
import com.github.zzave.teambalance.api.domain.model.TenantRouting
import com.github.zzave.teambalance.api.domain.port.BunqConnectionRepository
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
private val FIRST_GRANT = EncryptedToken("sealed-first")
private val SECOND_GRANT = EncryptedToken("sealed-second")
private val ADMIN = MemberId.random()

class JooqBunqConnectionRepositoryAdapterIT : TeamBalanceIT() {

    @Autowired
    lateinit var connections: BunqConnectionRepository

    @Autowired
    lateinit var tenants: TenantScopeGateway

    @Autowired
    lateinit var jdbcTemplate: JdbcTemplate

    @Autowired
    lateinit var tenantSchemaAdapter: TenantSchemaAdapter

    init {
        beforeTest { CalendarLinkFixture.seed(jdbcTemplate, tenantSchemaAdapter) }

        afterTest { jdbcTemplate.update("DELETE FROM ${CalendarLinkFixture.ALPHA_SCHEMA}.bunq_connection") }

        test("picking with the stored grant sets the account and leaves the rest of the row alone") {
            val saved = connection(FIRST_GRANT)
            tenants.within(ROUTING) { connections.replace(null, saved) }

            val picked = tenants.within(ROUTING) { connections.pickAccount(BunqAccountId("acc-1"), FIRST_GRANT) }

            picked shouldBe true
            tenants.within(ROUTING) { connections.find() } shouldBe saved.copy(accountId = BunqAccountId("acc-1"))
        }

        test("picking with a grant that was replaced since changes nothing") {
            val replaced = connection(EncryptedToken("sealed-second"))
            tenants.within(ROUTING) { connections.replace(null, replaced) }

            val picked = tenants.within(ROUTING) { connections.pickAccount(BunqAccountId("acc-1"), FIRST_GRANT) }

            picked shouldBe false
            tenants.within(ROUTING) { connections.find() } shouldBe replaced
        }

        test("picking after the connection was deleted writes no row") {
            val picked = tenants.within(ROUTING) { connections.pickAccount(BunqAccountId("acc-1"), FIRST_GRANT) }

            picked shouldBe false
            tenants.within(ROUTING) { connections.find() } shouldBe null
        }

        test("a reconnect replaces the row it read, clears the API session and keeps the given account") {
            tenants.within(ROUTING) { connections.replace(null, connection(FIRST_GRANT)) }
            jdbcTemplate.update("UPDATE ${CalendarLinkFixture.ALPHA_SCHEMA}.bunq_connection SET api_context_encrypted = 'ctx'")
            val read = tenants.within(ROUTING) { connections.find() }

            val next = connection(SECOND_GRANT).copy(accountId = BunqAccountId("acc-1"))
            tenants.within(ROUTING) { connections.replace(read, next) } shouldBe true

            tenants.within(ROUTING) { connections.find() } shouldBe next
            jdbcTemplate.queryForObject(
                "SELECT api_context_encrypted FROM ${CalendarLinkFixture.ALPHA_SCHEMA}.bunq_connection",
                String::class.java,
            ) shouldBe null
        }

        test("a first connect inserts the row") {
            val next = connection(SECOND_GRANT)
            tenants.within(ROUTING) { connections.replace(null, next) } shouldBe true
            tenants.within(ROUTING) { connections.find() } shouldBe next
        }

        test("a reconnect that read a pick-pending row does not undo a pick that landed after its read") {
            tenants.within(ROUTING) { connections.replace(null, connection(FIRST_GRANT)) }
            val read = tenants.within(ROUTING) { connections.find() }
            tenants.within(ROUTING) { connections.pickAccount(BunqAccountId("acc-1"), FIRST_GRANT) } shouldBe true

            tenants.within(ROUTING) { connections.replace(read, connection(SECOND_GRANT)) } shouldBe false

            tenants.within(ROUTING) { connections.find() } shouldBe connection(FIRST_GRANT).copy(accountId = BunqAccountId("acc-1"))
        }

        test("a reconnect does not bring back a connection that was disconnected after its read") {
            tenants.within(ROUTING) { connections.replace(null, connection(FIRST_GRANT)) }
            val read = tenants.within(ROUTING) { connections.find() }
            tenants.within(ROUTING) { connections.delete() }

            tenants.within(ROUTING) { connections.replace(read, connection(SECOND_GRANT)) } shouldBe false

            tenants.within(ROUTING) { connections.find() } shouldBe null
        }

        test("a first connect does not overwrite a connection that another callback wrote after its read") {
            val read = tenants.within(ROUTING) { connections.find() }
            tenants.within(ROUTING) { connections.replace(null, connection(FIRST_GRANT)) }

            tenants.within(ROUTING) { connections.replace(read, connection(SECOND_GRANT)) } shouldBe false

            tenants.within(ROUTING) { connections.find() } shouldBe connection(FIRST_GRANT)
        }
    }

    private fun connection(grant: EncryptedToken) = BunqConnection(
        accountId = null,
        grant = grant,
        connectedBy = ADMIN,
        connectedAt = Instant.parse("2026-10-28T12:00:00Z"),
    )
}
