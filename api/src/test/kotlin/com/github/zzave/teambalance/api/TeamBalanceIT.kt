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
import com.zaxxer.hikari.HikariDataSource
import io.kotest.core.spec.style.FunSpec
import io.kotest.extensions.spring.SpringTestExtension
import io.kotest.extensions.spring.SpringTestLifecycleMode
import io.kotest.extensions.spring.testContextManager
import org.slf4j.LoggerFactory
import org.springframework.boot.ApplicationRunner
import org.springframework.boot.DefaultApplicationArguments
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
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
import java.sql.DriverManager
import java.sql.SQLException
import java.sql.Statement
import java.util.concurrent.ConcurrentHashMap
import javax.sql.DataSource
import kotlin.time.measureTime

// MockMvc in every IT, so ITs with and without it share one cached context instead of two.
@AutoConfigureMockMvc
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
        // A throwaway database: no commit waits for the disk.
        val postgres: PostgreSQLContainer<*> = PostgreSQLContainer("postgres:17-alpine")
            .withCommand("postgres", "-c", "fsync=off", "-c", "synchronous_commit=off", "-c", "full_page_writes=off")
            .also { it.start() }

        private val log = LoggerFactory.getLogger(TeamBalanceIT::class.java)

        /** JDBC URLs whose database has a migrated template in this JVM. */
        private val templated = ConcurrentHashMap.newKeySet<String>()

        /**
         * Puts the database of [ctx] (the shared container, or a spec's own Postgres) back in the state a boot leaves
         * it in, then runs this app's ApplicationRunners (the demo seeders), so a cached context finds the data it
         * seeded at its own boot.
         *
         * The first reset per database in a JVM drops every schema and runs the platform migrations (with the test
         * seed) and the tenant migrations of the seeded teams, then saves the result as `<db>_template`. Every later
         * reset copies that template over the database: Flyway replaying 50 migrations took about 1 s per spec, a
         * copy takes a fraction of that. The copy needs every connection to the database closed, so this pool's are
         * evicted, and the pools of other cached contexts find theirs closed when their own spec resets.
         */
        fun resetDatabase(ctx: ApplicationContext) {
            val pool = ctx.getBean(DataSource::class.java).unwrap(HikariDataSource::class.java)
            val db = pool.jdbcUrl.substringAfterLast('/').substringBefore('?')
            val template = "${db}_template"
            val first = templated.add(pool.jdbcUrl)
            val restore = measureTime {
                pool.hikariPoolMXBean.softEvictConnections()
                if (first) {
                    migrateFromEmpty(ctx, pool)
                    pool.hikariPoolMXBean.softEvictConnections()
                    admin(pool, db) { st ->
                        st.execute("DROP DATABASE IF EXISTS \"$template\"")
                        st.execute(
                            "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '$db' AND pid <> pg_backend_pid()",
                        )
                        st.execute("CREATE DATABASE \"$template\" TEMPLATE \"$db\"")
                    }
                } else {
                    admin(pool, db) { st ->
                        st.execute("DROP DATABASE \"$db\" WITH (FORCE)")
                        st.execute("CREATE DATABASE \"$db\" TEMPLATE \"$template\"")
                    }
                }
                // Again after the copy: a background task (a prod-profile scheduler) can take a connection after the
                // first eviction, which the drop then closes. Hikari skips its validity check on a connection used
                // in the last 500 ms, so it would hand that closed one to the spec.
                pool.hikariPoolMXBean.softEvictConnections()
            }
            val runners = measureTime {
                ctx.getBeansOfType(ApplicationRunner::class.java).values
                    .filter { it.javaClass.name.startsWith("com.github.zzave.teambalance.") }
                    .forEach { it.run(DefaultApplicationArguments()) }
            }
            log.info(
                "Test database reset in {} ({} {}, runners {})",
                restore + runners, if (first) "migrations and template" else "copy of the template", restore, runners,
            )
        }

        private fun migrateFromEmpty(ctx: ApplicationContext, pool: DataSource) {
            pool.connection.use { conn ->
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
        }

        /**
         * Runs [block] on a connection to the server's `postgres` database, so [db] itself can be dropped or copied.
         * Retried: a background task of a cached context can open a connection to [db] just before the copy.
         */
        private fun admin(pool: HikariDataSource, db: String, block: (Statement) -> Unit) {
            val url = pool.jdbcUrl.replaceFirst(Regex("/$db(\\?|$)"), "/postgres$1")
            var attempt = 1
            while (true) {
                try {
                    DriverManager.getConnection(url, pool.username, pool.password).use { conn -> conn.createStatement().use(block) }
                    return
                } catch (e: SQLException) {
                    if (attempt++ == 3) throw e
                }
            }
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
