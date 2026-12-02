package com.github.zzave.teambalance.api.domain.port

import com.github.zzave.teambalance.api.domain.model.SchemaName

/**
 * Creates a team's tenant schema and migrates it to head. Idempotent: provisioning an already-current
 * schema is a no-op, so create-team can retry safely and the startup runner can re-run it every boot.
 */
interface TenantProvisioningGateway {
    fun provisionTenant(schemaName: SchemaName)
}
