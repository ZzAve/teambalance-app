package com.github.zzave.teambalance.api.infrastructure.multitenancy

import com.github.zzave.teambalance.api.TeamBalanceIT
import io.kotest.matchers.collections.shouldContainExactlyInAnyOrder
import org.flywaydb.core.Flyway
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.jdbc.core.JdbcTemplate
import java.util.UUID
import javax.sql.DataSource

private const val SCHEMA = "attendance_changes_migration"

/**
 * V033 gives every existing answer its first Attendance Change (ADR-0052). This spec stops a schema at V032,
 * writes the shapes a live tenant holds, and runs the rest the way startup does.
 */
class AttendanceChangesMigrationIT : TeamBalanceIT() {

    @Autowired
    lateinit var dataSource: DataSource

    @Autowired
    lateinit var jdbcTemplate: JdbcTemplate

    @Autowired
    lateinit var tenantSchemaAdapter: TenantSchemaAdapter

    init {
        test("every answer gets one change with its state, setter and time; a stored NOT_RESPONDED row gets none") {
            tenantSchemaAdapter.provisionPlatformSchema()
            jdbcTemplate.execute("DROP SCHEMA IF EXISTS $SCHEMA CASCADE")
            jdbcTemplate.execute("CREATE SCHEMA $SCHEMA")
            Flyway.configure()
                .dataSource(dataSource)
                .schemas(SCHEMA)
                .locations("classpath:db/tenant-migration")
                .table("flyway_tenant_schema_history")
                .target("32")
                .load()
                .migrate()
            jdbcTemplate.execute(
                """
                INSERT INTO $SCHEMA.events (uuid, event_type_id, title, start_time, end_time, created_by_member_id)
                SELECT gen_random_uuid(), id, 'Training', now(), now(), gen_random_uuid()
                FROM $SCHEMA.event_types WHERE name = 'Training'
                """,
            )
            val jan = UUID.randomUUID()
            val lisa = UUID.randomUUID()
            val tom = UUID.randomUUID()
            val legacy = UUID.randomUUID()
            // A Platform Admin's Account id: no Member carries it.
            val operator = UUID.randomUUID()
            listOf(
                Triple(jan, "ATTENDING", jan),
                Triple(lisa, "ABSENT", jan),
                Triple(tom, "MAYBE", operator),
                Triple(legacy, "NOT_RESPONDED", legacy),
            ).forEach { (member, state, changedBy) ->
                jdbcTemplate.update(
                    "INSERT INTO $SCHEMA.attendances (event_id, member_id, state, changed_by_member_id, updated_at) " +
                        "SELECT id, ?, ?, ?, TIMESTAMPTZ '2026-09-01 12:00:00+00' FROM $SCHEMA.events",
                    member, state, changedBy,
                )
            }

            tenantSchemaAdapter.provisionTenantSchema(SCHEMA)

            val expected = listOf(
                "$jan ATTENDING $jan true",
                "$lisa ABSENT $jan true",
                "$tom MAYBE $operator true",
            )
            jdbcTemplate.queryForList(
                "SELECT c.member_id || ' ' || c.state || ' ' || c.changed_by_member_id || ' ' || " +
                    "(c.changed_at = TIMESTAMPTZ '2026-09-01 12:00:00+00') FROM $SCHEMA.attendance_changes c",
                String::class.java,
            ).map { it!! } shouldContainExactlyInAnyOrder expected
        }
    }
}
