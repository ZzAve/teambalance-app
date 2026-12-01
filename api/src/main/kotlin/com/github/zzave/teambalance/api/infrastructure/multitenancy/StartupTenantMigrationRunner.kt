package com.github.zzave.teambalance.api.infrastructure.multitenancy

import com.github.zzave.teambalance.api.domain.port.TeamRepository
import org.springframework.beans.factory.InitializingBean
import org.springframework.context.annotation.DependsOn
import org.springframework.stereotype.Component

@Component
@DependsOn("platformSchemaInitializer")
class StartupTenantMigrationRunner(
    private val teamRepository: TeamRepository,
    private val tenantSchemaAdapter: TenantSchemaAdapter,
) : InitializingBean {

    override fun afterPropertiesSet() = migrateAllTenantSchemas()

    fun migrateAllTenantSchemas() {
        teamRepository.findAllSchemaNames().forEach { tenantSchemaAdapter.provisionTenantSchema(it.value) }
    }
}
