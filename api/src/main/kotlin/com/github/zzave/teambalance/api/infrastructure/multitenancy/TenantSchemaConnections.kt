package com.github.zzave.teambalance.api.infrastructure.multitenancy

import com.zaxxer.hikari.HikariDataSource
import org.slf4j.LoggerFactory
import java.sql.Connection
import java.sql.SQLException
import javax.sql.DataSource

private val log = LoggerFactory.getLogger("app.teambalance.TenantSchemaConnections")

internal fun Connection.routeTo(schema: String): Connection {
    try {
        this.schema = schema
    } catch (e: SQLException) {
        closeSuppressing(e)
        throw e
    }
    return this
}

internal fun Connection.resetAndClose(evict: (Connection) -> Unit) {
    try {
        schema = TenantContext.PUBLIC_SCHEMA
    } catch (e: SQLException) {
        evict(this)
        log.warn("Could not reset a released connection to {}; evicted it from the pool", TenantContext.PUBLIC_SCHEMA, e)
    } finally {
        close()
    }
}

internal fun DataSource.evictFromPool(connection: Connection) {
    if (isWrapperFor(HikariDataSource::class.java)) unwrap(HikariDataSource::class.java).evictConnection(connection)
}

private fun Connection.closeSuppressing(cause: Exception) {
    try {
        close()
    } catch (closeFailure: SQLException) {
        cause.addSuppressed(closeFailure)
    }
}
