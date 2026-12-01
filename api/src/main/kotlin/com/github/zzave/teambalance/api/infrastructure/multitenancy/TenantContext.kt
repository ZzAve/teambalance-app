package com.github.zzave.teambalance.api.infrastructure.multitenancy

object TenantContext {
    const val PUBLIC_SCHEMA = "public"

    const val NO_TENANT_SCHEMA = "__no_tenant__"

    private val current = InheritableThreadLocal<String>()

    fun set(schemaName: String) = current.set(schemaName)

    fun get(): String = current.get() ?: PUBLIC_SCHEMA

    fun routingSchema(): String = current.get() ?: NO_TENANT_SCHEMA

    fun isSet(): Boolean = current.get() != null
    fun clear() = current.remove()
}
