package com.github.zzave.teambalance.api.infrastructure.multitenancy

import org.jooq.ConnectionProvider
import org.jooq.impl.DataSourceConnectionProvider
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration
import org.springframework.transaction.PlatformTransactionManager
import javax.sql.DataSource

@Configuration
class TenantConnectionConfiguration {

    @Bean
    fun transactionManager(dataSource: DataSource): PlatformTransactionManager =
        TenantRoutingTransactionManager(dataSource)

    @Bean
    fun jooqConnectionProvider(dataSource: DataSource): ConnectionProvider =
        DataSourceConnectionProvider(TenantRoutingDataSource(dataSource))
}
