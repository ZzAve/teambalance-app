package com.github.zzave.teambalance.api.infrastructure.multitenancy

import org.slf4j.LoggerFactory
import org.springframework.jdbc.datasource.JdbcTransactionObjectSupport
import org.springframework.jdbc.support.JdbcTransactionManager
import org.springframework.transaction.CannotCreateTransactionException
import org.springframework.transaction.TransactionDefinition
import java.sql.Connection
import java.sql.SQLException
import javax.sql.DataSource

private val log = LoggerFactory.getLogger(TenantRoutingTransactionManager::class.java)

class TenantRoutingTransactionManager(
    dataSource: DataSource,
    private val evict: (Connection) -> Unit = dataSource::evictFromPool,
) : JdbcTransactionManager(dataSource) {

    override fun doBegin(transaction: Any, definition: TransactionDefinition) {
        super.doBegin(transaction, definition)
        try {
            connectionOf(transaction)?.schema = TenantContext.routingSchema()
        } catch (e: SQLException) {
            runCatching { doCleanupAfterCompletion(transaction) }.onFailure(e::addSuppressed)
            throw CannotCreateTransactionException("Could not route the transaction to the current tenant", e)
        }
    }

    override fun doCleanupAfterCompletion(transaction: Any) {
        try {
            connectionOf(transaction)?.resetSchemaOrEvict()
        } finally {
            super.doCleanupAfterCompletion(transaction)
        }
    }

    private fun Connection.resetSchemaOrEvict() {
        try {
            schema = TenantContext.PUBLIC_SCHEMA
        } catch (e: SQLException) {
            evict(this)
            log.warn("Could not reset a released connection to {}; evicted it from the pool", TenantContext.PUBLIC_SCHEMA, e)
        }
    }

    private fun connectionOf(transaction: Any) =
        (transaction as JdbcTransactionObjectSupport).connectionHolder?.connection
}
