package com.github.zzave.teambalance.api.infrastructure.multitenancy

import com.github.zzave.teambalance.api.TeamBalanceIT
import io.kotest.matchers.collections.shouldContain
import io.kotest.matchers.shouldBe
import io.kotest.matchers.types.shouldBeInstanceOf
import org.springframework.beans.factory.InitializingBean
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.context.ConfigurableApplicationContext
import org.springframework.core.io.support.PathMatchingResourcePatternResolver
import org.springframework.jdbc.core.JdbcTemplate
import java.util.UUID

class StartupTenantMigrationRunnerIT : TeamBalanceIT() {

    @Autowired
    lateinit var runner: StartupTenantMigrationRunner

    @Autowired
    lateinit var jdbcTemplate: JdbcTemplate

    @Autowired
    lateinit var applicationContext: ConfigurableApplicationContext

    init {
        test("migrates every tenant schema listed in public.teams to head") {
            val schemas = listOf(seedTeam(), seedTeam())

            runner.migrateAllTenantSchemas()

            val head = tenantMigrationsOnClasspath()
            for (schema in schemas) {
                appliedTenantMigrations(schema) shouldBe head
            }
        }

        test("is wired to run at startup, after the platform schema is provisioned") {
            runner.shouldBeInstanceOf<InitializingBean>()

            applicationContext.beanFactory
                .getBeanDefinition("startupTenantMigrationRunner")
                .dependsOn.orEmpty().toList() shouldContain "platformSchemaInitializer"
        }
    }

    private fun seedTeam(): String {
        val token = UUID.randomUUID().toString().replace("-", "").take(12)
        val schema = "team_s1_$token"
        jdbcTemplate.update(
            "INSERT INTO public.teams (name, slug, schema_name) VALUES (?, ?, ?)",
            "Slice1 $token",
            "slice1-$token",
            schema,
        )
        return schema
    }

    private fun appliedTenantMigrations(schema: String): Int = jdbcTemplate.queryForObject(
        "SELECT COUNT(*) FROM \"$schema\".flyway_tenant_schema_history " +
            "WHERE success = true AND version IS NOT NULL AND \"type\" <> 'BASELINE'",
        Int::class.java,
    ) ?: 0

    private fun tenantMigrationsOnClasspath(): Int =
        PathMatchingResourcePatternResolver()
            .getResources("classpath*:db/tenant-migration/V*__*.sql")
            .size
}
