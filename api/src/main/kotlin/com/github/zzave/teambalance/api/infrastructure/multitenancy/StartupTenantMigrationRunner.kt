package com.github.zzave.teambalance.api.infrastructure.multitenancy

import com.github.zzave.teambalance.api.domain.port.TeamRepository
import org.springframework.beans.factory.InitializingBean
import org.springframework.context.annotation.DependsOn
import org.springframework.stereotype.Component

/**
 * Runs during context refresh as an [InitializingBean] (mirroring [PlatformSchemaInitializer]) so it
 * completes before boot is "done", closing the startup race. `@DependsOn` orders it after
 * [PlatformSchemaInitializer], which creates `public.teams` — the source of truth this reads.
 */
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
