package com.github.zzave.teambalance.api

import com.github.zzave.teambalance.api.domain.port.EmailGateway
import com.github.zzave.teambalance.api.domain.port.MatchFeedGateway
import com.github.zzave.teambalance.api.domain.port.PlatformProvisioningGateway
import com.github.zzave.teambalance.api.infrastructure.email.FakeEmailGateway
import com.github.zzave.teambalance.api.infrastructure.multitenancy.StartupTenantMigrationRunner
import com.github.zzave.teambalance.api.infrastructure.persistence.SqlFaultInjectorConfig
import com.github.zzave.teambalance.api.infrastructure.persistence.SqlStatementRecorderConfig
import com.github.zzave.teambalance.api.interfaces.FakeMatchFeedGateway
import com.github.zzave.teambalance.api.interfaces.SwitchableBunqGatewayConfig
import io.kotest.core.spec.style.FunSpec
import io.kotest.extensions.spring.SpringTestExtension
import io.kotest.extensions.spring.SpringTestLifecycleMode
import io.kotest.extensions.spring.testContextManager
import org.slf4j.LoggerFactory
import org.springframework.boot.ApplicationRunner
import org.springframework.boot.DefaultApplicationArguments
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.test.context.TestConfiguration
import org.springframework.context.ApplicationContext
import org.springframework.context.ApplicationContextInitializer
import org.springframework.context.ConfigurableApplicationContext
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Import
import org.springframework.context.annotation.Primary
import org.springframework.context.annotation.Profile
import org.springframework.test.context.ActiveProfiles
import org.springframework.test.context.ContextConfiguration
import org.testcontainers.containers.PostgreSQLContainer
import javax.sql.DataSource
import kotlin.time.measureTime

@SpringBootTest
@ActiveProfiles("test")
@ContextConfiguration(initializers = [TeamBalanceIT.Initializer::class])
@Import(TeamBalanceIT.SharedTestDoubles::class)
abstract class TeamBalanceIT : FunSpec() {

    init {
        extension(SpringTestExtension(SpringTestLifecycleMode.Test))
        // Every spec starts from the database a fresh boot gives, whatever specs ran before it in this JVM.
        beforeSpec { resetDatabase(testContextManager().testContext.applicationContext) }
    }

    companion object {
        val postgres: PostgreSQLContainer<*> = PostgreSQLContainer("postgres:17-alpine")
            .also { it.start() }

        private val log = LoggerFactory.getLogger(TeamBalanceIT::class.java)

        /**
         * Drops every schema in the database of [ctx] (the shared container, or a spec's own Postgres), then
         * repeats what a boot does to it: the platform migrations (with the test seed), the tenant migrations
         * of the seeded teams, and this app's ApplicationRunners (the demo seeders), so a cached context finds
         * the data it seeded at its own boot.
         */
        fun resetDatabase(ctx: ApplicationContext) {
            val took = measureTime {
                ctx.getBean(DataSource::class.java).connection.use { conn ->
                    conn.createStatement().use { st ->
                        val schemas = st.executeQuery(
                            "SELECT nspname FROM pg_namespace WHERE nspname NOT LIKE 'pg\\_%' AND nspname <> 'information_schema'",
                        ).use { rs -> generateSequence { if (rs.next()) rs.getString(1) else null }.toList() }
                        schemas.forEach { st.execute("DROP SCHEMA \"$it\" CASCADE") }
                        st.execute("CREATE SCHEMA public")
                    }
                }
                ctx.getBean(PlatformProvisioningGateway::class.java).provisionPlatformSchema()
                ctx.getBean(StartupTenantMigrationRunner::class.java).migrateAllTenantSchemas()
                ctx.getBeansOfType(ApplicationRunner::class.java).values
                    .filter { it.javaClass.name.startsWith("com.github.zzave.teambalance.") }
                    .forEach { it.run(DefaultApplicationArguments()) }
            }
            log.info("Test database reset in {}", took)
        }
    }

    class Initializer : ApplicationContextInitializer<ConfigurableApplicationContext> {
        override fun initialize(ctx: ConfigurableApplicationContext) {
            val env = ctx.environment.systemProperties
            env["spring.datasource.url"] = postgres.jdbcUrl
            env["spring.datasource.username"] = postgres.username
            env["spring.datasource.password"] = postgres.password
        }
    }

    /**
     * Every test double an IT needs, registered in every context, so classes that differ only in the
     * doubles they use share one cached Spring context instead of booting their own. The fault
     * injectors pass through unless a test uses their sentinel value, and the Bunq gateway unless a
     * test switches it. Skipped under `prod` (no fake Bunq adapter to wrap) and `e2e` (its own
     * recording email adapter), so those contexts keep their real beans.
     */
    @TestConfiguration
    @Profile("!prod & !e2e")
    @Import(
        SwitchableBunqGatewayConfig::class,
        SqlFaultInjectorConfig::class,
        SqlStatementRecorderConfig::class,
    )
    class SharedTestDoubles {
        @Bean
        @Primary
        fun emailGateway(): EmailGateway = FakeEmailGateway()

        @Bean
        @Primary
        fun matchFeedGateway(): MatchFeedGateway = FakeMatchFeedGateway()
    }
}
