package com.github.zzave.teambalance.api.infrastructure.persistence

import com.github.zzave.teambalance.api.TeamBalanceIT
import com.github.zzave.teambalance.api.domain.model.ExpenseDescription
import com.github.zzave.teambalance.api.domain.model.MemberId
import com.github.zzave.teambalance.api.domain.model.Money
import com.github.zzave.teambalance.api.domain.model.OutOfPocketExpense
import com.github.zzave.teambalance.api.domain.model.OutOfPocketExpenseId
import com.github.zzave.teambalance.api.domain.model.SchemaName
import com.github.zzave.teambalance.api.domain.model.TeamId
import com.github.zzave.teambalance.api.domain.model.TenantRouting
import com.github.zzave.teambalance.api.domain.port.OutOfPocketExpenseRepository
import com.github.zzave.teambalance.api.domain.port.TenantScopeGateway
import com.github.zzave.teambalance.api.infrastructure.multitenancy.TenantSchemaAdapter
import com.github.zzave.teambalance.api.interfaces.CalendarLinkFixture
import io.kotest.matchers.shouldBe
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.jdbc.core.JdbcTemplate
import java.time.LocalDate
import java.util.UUID

private val ROUTING = TenantRouting(
    TeamId(UUID.fromString(CalendarLinkFixture.ALPHA_TEAM)),
    SchemaName(CalendarLinkFixture.ALPHA_SCHEMA),
)

class JooqOutOfPocketExpenseRepositoryAdapterIT : TeamBalanceIT() {

    @Autowired
    lateinit var expenses: OutOfPocketExpenseRepository

    @Autowired
    lateinit var tenants: TenantScopeGateway

    @Autowired
    lateinit var jdbcTemplate: JdbcTemplate

    @Autowired
    lateinit var tenantSchemaAdapter: TenantSchemaAdapter

    init {
        beforeTest { CalendarLinkFixture.seed(jdbcTemplate, tenantSchemaAdapter) }

        test("an update of a stored expense reports the change") {
            val stored = expense()
            tenants.within(ROUTING) { expenses.insert(stored) }

            tenants.within(ROUTING) { expenses.update(stored.copy(amount = Money(500))) } shouldBe true

            tenants.within(ROUTING) { expenses.find(stored.id) } shouldBe stored.copy(amount = Money(500))
        }

        test("an update of an expense deleted after it was read reports that nothing changed") {
            val stored = expense()
            tenants.within(ROUTING) { expenses.insert(stored) }
            val read = tenants.within(ROUTING) { expenses.find(stored.id) }!!
            tenants.within(ROUTING) { expenses.delete(stored.id) }

            tenants.within(ROUTING) { expenses.update(read.copy(amount = Money(500))) } shouldBe false

            tenants.within(ROUTING) { expenses.find(stored.id) } shouldBe null
        }
    }

    private fun expense() = OutOfPocketExpense(
        id = OutOfPocketExpenseId.random(),
        paidBy = MemberId(UUID.fromString(CalendarLinkFixture.ALPHA_MEMBER_ID)),
        amount = Money(1_250),
        date = LocalDate.parse("2026-11-01"),
        description = ExpenseDescription.parse("Balls"),
    )
}
