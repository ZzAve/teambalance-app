package com.github.zzave.teambalance.api.infrastructure.devdata

import com.github.zzave.teambalance.api.domain.model.SchemaName
import com.github.zzave.teambalance.api.domain.port.TenantProvisioningGateway
import org.slf4j.LoggerFactory
import org.springframework.boot.ApplicationArguments
import org.springframework.boot.ApplicationRunner
import org.springframework.beans.factory.annotation.Value
import org.springframework.core.io.ClassPathResource
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator
import org.springframework.stereotype.Component
import javax.sql.DataSource

@Component
class DemoDataSeeder(
    private val tenantProvisioningGateway: TenantProvisioningGateway,
    private val dataSource: DataSource,
    @Value("\${teambalance.demo-data.enabled:false}") private val enabled: Boolean,
) : ApplicationRunner {
    private val log = LoggerFactory.getLogger(DemoDataSeeder::class.java)

    override fun run(args: ApplicationArguments) {
        if (!enabled) return
        log.info("Seeding demo team 'Setpoint VT' and its tenant schema")
        tenantProvisioningGateway.provisionTenant(SchemaName("team_setpoint_vt"))
        ResourceDatabasePopulator(ClassPathResource("db/seed/demo_data.sql")).execute(dataSource)
    }
}
