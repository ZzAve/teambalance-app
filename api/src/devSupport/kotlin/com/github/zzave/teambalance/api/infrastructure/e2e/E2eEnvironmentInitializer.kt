package com.github.zzave.teambalance.api.infrastructure.e2e

import com.github.zzave.teambalance.api.domain.model.SchemaName
import com.github.zzave.teambalance.api.domain.port.TenantProvisioningGateway
import org.slf4j.LoggerFactory
import org.springframework.boot.ApplicationArguments
import org.springframework.boot.ApplicationRunner
import org.springframework.context.annotation.Profile
import org.springframework.core.io.ClassPathResource
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator
import org.springframework.stereotype.Component
import javax.sql.DataSource

@Component
@Profile("e2e")
class E2eEnvironmentInitializer(
    private val tenantProvisioningGateway: TenantProvisioningGateway,
    private val dataSource: DataSource,
) : ApplicationRunner {
    private val log = LoggerFactory.getLogger(E2eEnvironmentInitializer::class.java)

    override fun run(args: ApplicationArguments) {
        log.info("Provisioning e2e tenant schemas 'team_test' + 'team_test_two' and applying seed fixture")
        tenantProvisioningGateway.provisionTenant(SchemaName("team_test"))
        tenantProvisioningGateway.provisionTenant(SchemaName("team_test_two"))
        ResourceDatabasePopulator(ClassPathResource("db/e2e/seed.sql")).execute(dataSource)
    }
}
