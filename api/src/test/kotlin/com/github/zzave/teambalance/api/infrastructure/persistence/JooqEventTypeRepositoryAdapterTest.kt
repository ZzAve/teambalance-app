package com.github.zzave.teambalance.api.infrastructure.persistence

import com.github.zzave.teambalance.api.TeamBalanceIT
import com.github.zzave.teambalance.api.domain.exception.CannotArchiveLastEventTypeException
import com.github.zzave.teambalance.api.domain.model.EventTypeId
import com.github.zzave.teambalance.api.domain.port.EventTypeRepository
import com.github.zzave.teambalance.api.infrastructure.multitenancy.TenantContext
import com.github.zzave.teambalance.api.infrastructure.multitenancy.TenantSchemaAdapter
import io.kotest.assertions.throwables.shouldThrow
import io.kotest.matchers.shouldBe
import io.kotest.matchers.types.shouldBeInstanceOf
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.transaction.PlatformTransactionManager
import java.util.UUID

class JooqEventTypeRepositoryAdapterTest : TeamBalanceIT() {

    @Autowired
    lateinit var eventTypeRepository: EventTypeRepository

    @Autowired
    lateinit var jdbcTemplate: JdbcTemplate

    @Autowired
    lateinit var transactionManager: PlatformTransactionManager

    @Autowired
    lateinit var tenantSchemaAdapter: TenantSchemaAdapter

    init {
        // tenantWithTwoActiveTypes routes this thread to a tenant; a later spec on the same thread must not inherit it.
        afterTest { TenantContext.clear() }
        test("archive refuses to archive the last active event type") {
            val (training, match) = tenantWithTwoActiveTypes()
            eventTypeRepository.archive(match, migrateEventsTo = null)

            shouldThrow<CannotArchiveLastEventTypeException> { eventTypeRepository.archive(training, migrateEventsTo = null) }
            activeTypeCount() shouldBe 1
        }

        // Two admins archive the last two active types at the same time: the second waits for the first and then fails.
        test("archiving the last two active types concurrently leaves one active") {
            val (training, match) = tenantWithTwoActiveTypes()

            val failure = runSecondWhileFirstHoldsLocks(
                transactionManager,
                { eventTypeRepository.archive(training, migrateEventsTo = null) },
                { eventTypeRepository.archive(match, migrateEventsTo = training) },
            )

            failure.shouldBeInstanceOf<CannotArchiveLastEventTypeException>()
            activeTypeCount() shouldBe 1
        }
    }

    // The tenant migration seeds Training, Match and Other; Other is archived so two remain active.
    private fun tenantWithTwoActiveTypes(): Pair<EventTypeId, EventTypeId> {
        tenantSchemaAdapter.provisionPlatformSchema()
        val schema = "team_${UUID.randomUUID().toString().replace("-", "")}"
        tenantSchemaAdapter.provisionTenantSchema(schema)
        TenantContext.set(schema)
        jdbcTemplate.update("UPDATE $schema.event_types SET archived = true WHERE uuid = ?", seeded(3))
        return EventTypeId(seeded(1)) to EventTypeId(seeded(2))
    }

    private fun seeded(n: Int) = UUID.fromString("c0000000-0000-0000-0000-00000000000$n")

    private fun activeTypeCount() = eventTypeRepository.findAll().count { !it.archived }
}
