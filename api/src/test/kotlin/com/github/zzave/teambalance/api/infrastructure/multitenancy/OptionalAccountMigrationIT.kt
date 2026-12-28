package com.github.zzave.teambalance.api.infrastructure.multitenancy

import com.github.zzave.teambalance.api.TeamBalanceIT
import io.kotest.matchers.shouldBe
import org.flywaydb.core.Flyway
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.jdbc.datasource.DriverManagerDataSource
import org.springframework.beans.factory.annotation.Autowired

private const val DB = "optional_account_migration_it"
private const val TEAM_A = "c5000000-0000-0000-0000-00000000000a"
private const val TEAM_B = "c5000000-0000-0000-0000-00000000000b"
private const val USER = "c5000000-0000-0000-0000-000000000001"

/** V022 makes `team_members.user_id` optional and leaves every existing Member as it was. */
class OptionalAccountMigrationIT : TeamBalanceIT() {

    @Autowired
    lateinit var jdbcTemplate: JdbcTemplate

    init {
        test("V022 keeps every Member and lets a Team hold several Members without an Account") {
            jdbcTemplate.execute("DROP DATABASE IF EXISTS $DB WITH (FORCE)")
            jdbcTemplate.execute("CREATE DATABASE $DB")
            val url = TeamBalanceIT.postgres.jdbcUrl.substringBeforeLast('/') + "/$DB"
            val scratch = DriverManagerDataSource(url, TeamBalanceIT.postgres.username, TeamBalanceIT.postgres.password)
            val db = JdbcTemplate(scratch)
            fun migrate(target: String) = Flyway.configure()
                .dataSource(scratch)
                .schemas("public")
                .locations("classpath:db/migration")
                .baselineOnMigrate(true)
                .baselineVersion("0")
                .target(target)
                .load()
                .migrate()

            migrate("21")
            db.update("INSERT INTO public.users (id, email, display_name) VALUES (?::uuid, 'v022@test.com', 'V022')", USER)
            listOf(TEAM_A to "v022-a", TEAM_B to "v022-b").forEach { (team, slug) ->
                db.update("INSERT INTO public.teams (id, name, slug, schema_name) VALUES (?::uuid, ?, ?, ?)", team, slug, slug, slug)
                db.update("INSERT INTO public.team_members (team_id, user_id, role) VALUES (?::uuid, ?::uuid, 'ADMIN')", team, USER)
            }
            val rows = "SELECT id, team_id, user_id, role, active FROM public.team_members ORDER BY team_id"
            val before = db.queryForList(rows)

            migrate("22")

            db.queryForList(rows) shouldBe before
            repeat(2) {
                db.update("INSERT INTO public.team_members (team_id, role) VALUES (?::uuid, 'USER')", TEAM_A)
            }
            db.queryForObject("SELECT count(*) FROM public.team_members WHERE user_id IS NULL", Long::class.java) shouldBe 2L
        }
    }
}
