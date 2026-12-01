package com.github.zzave.teambalance.api.infrastructure.persistence

import org.jooq.ExecuteContext
import org.jooq.ExecuteListener
import org.jooq.ExecuteListenerProvider
import org.jooq.Table
import org.jooq.impl.DefaultExecuteListenerProvider
import org.jooq.impl.QOM
import org.springframework.boot.test.context.TestConfiguration
import org.springframework.context.annotation.Bean
import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.atomic.AtomicInteger

class SqlFaultInjector : ExecuteListener {

    private val rules = CopyOnWriteArrayList<SqlFault>()
    private val hooks = CopyOnWriteArrayList<(ExecuteContext) -> Unit>()

    override fun executeStart(ctx: ExecuteContext) {
        hooks.forEach { it(ctx) }
        rules.firstOrNull { it.matches(ctx) }?.let { throw it.failure() }
    }

    fun <T> hookWhile(hook: (ExecuteContext) -> Unit, block: () -> T): T {
        hooks += hook
        try {
            return block()
        } finally {
            hooks -= hook
        }
    }

    fun <T> failWhile(fault: SqlFault, block: () -> T): T {
        rules += fault
        try {
            return block()
        } finally {
            rules -= fault
        }
    }
}

class SqlFault(
    val failure: () -> RuntimeException,
    val matches: (ExecuteContext) -> Boolean,
) {
    companion object {
        fun onInsertInto(table: Table<*>, failure: () -> RuntimeException) = SqlFault(failure) { ctx ->
            (ctx.query() as? QOM.Insert<*>)?.`$into`() == table
        }

        fun onNthInsertInto(table: Table<*>, nth: Int, boundValue: Any, failure: () -> RuntimeException): SqlFault {
            val seen = AtomicInteger()
            return SqlFault(failure) { ctx ->
                val insert = ctx.query() as? QOM.Insert<*>
                insert?.`$into`() == table &&
                    insert.params.values.any { it.value == boundValue } &&
                    seen.incrementAndGet() == nth
            }
        }

        fun onUpdate(table: Table<*>, failure: () -> RuntimeException) = SqlFault(failure) { ctx ->
            (ctx.query() as? QOM.Update<*>)?.`$table`() == table
        }
    }
}

@TestConfiguration
class SqlFaultInjectorConfig {
    @Bean
    fun sqlFaultInjector() = SqlFaultInjector()

    @Bean
    fun sqlFaultInjectorProvider(injector: SqlFaultInjector): ExecuteListenerProvider =
        DefaultExecuteListenerProvider(injector)
}
