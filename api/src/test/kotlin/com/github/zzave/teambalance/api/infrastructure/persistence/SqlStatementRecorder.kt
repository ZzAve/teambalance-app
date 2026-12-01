package com.github.zzave.teambalance.api.infrastructure.persistence

import org.jooq.ExecuteContext
import org.jooq.ExecuteListener
import org.jooq.ExecuteListenerProvider
import org.jooq.impl.DefaultExecuteListenerProvider
import org.springframework.boot.test.context.TestConfiguration
import org.springframework.context.annotation.Bean
import java.util.concurrent.CopyOnWriteArrayList

class RecordedStatement(val sql: String, var rowsFetched: Int = 0)

class SqlStatementRecorder : ExecuteListener {

    @Volatile
    private var recorded: MutableList<RecordedStatement>? = null

    override fun executeEnd(ctx: ExecuteContext) {
        val statements = recorded ?: return
        val statement = RecordedStatement(ctx.sql().orEmpty())
        statements.add(statement)
        ctx.data(STATEMENT_KEY, statement)
    }

    override fun resultEnd(ctx: ExecuteContext) {
        (ctx.data(STATEMENT_KEY) as? RecordedStatement)?.rowsFetched = ctx.result()?.size ?: 0
    }

    fun recording(block: () -> Unit): List<RecordedStatement> {
        val statements = CopyOnWriteArrayList<RecordedStatement>()
        recorded = statements
        try {
            block()
        } finally {
            recorded = null
        }
        return statements.toList()
    }

    private companion object {
        const val STATEMENT_KEY = "recordedStatement"
    }
}

@TestConfiguration
class SqlStatementRecorderConfig {
    @Bean
    fun sqlStatementRecorder() = SqlStatementRecorder()

    @Bean
    fun sqlStatementRecorderProvider(recorder: SqlStatementRecorder): ExecuteListenerProvider =
        DefaultExecuteListenerProvider(recorder)
}
