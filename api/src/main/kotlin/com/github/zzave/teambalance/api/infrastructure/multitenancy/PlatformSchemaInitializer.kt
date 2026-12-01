package com.github.zzave.teambalance.api.infrastructure.multitenancy

import org.slf4j.LoggerFactory
import org.springframework.beans.factory.InitializingBean
import org.springframework.stereotype.Component

@Component
class PlatformSchemaInitializer(
    private val tenantSchemaAdapter: TenantSchemaAdapter,
) : InitializingBean {
    private val log = LoggerFactory.getLogger(PlatformSchemaInitializer::class.java)

    override fun afterPropertiesSet() {
        log.info("Provisioning platform (public) schema")
        tenantSchemaAdapter.provisionPlatformSchema()
    }
}
