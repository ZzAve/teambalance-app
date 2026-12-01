package com.github.zzave.teambalance.api.domain.port

/** Migrates the platform (`public`) schema to head. */
interface PlatformProvisioningGateway {
    fun provisionPlatformSchema()
}
