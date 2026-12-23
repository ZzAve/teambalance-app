package com.github.zzave.teambalance.api.infrastructure.multitenancy

import com.github.zzave.teambalance.api.TeamBalanceIT
import io.kotest.matchers.collections.shouldContainExactlyInAnyOrder
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.jdbc.core.JdbcTemplate

class TenantSchemaAdapterTest : TeamBalanceIT() {

    @Autowired
    lateinit var tenantSchemaAdapter: TenantSchemaAdapter

    @Autowired
    lateinit var jdbcTemplate: JdbcTemplate

    init {
        test("provisioning a tenant creates schema with all tables") {
            tenantSchemaAdapter.provisionTenantSchema("team_test_team")

            val tables = jdbcTemplate.queryForList(
                """
                SELECT table_name FROM information_schema.tables
                WHERE table_schema = 'team_test_team'
                ORDER BY table_name
                """,
                String::class.java,
            )

            tables.shouldContainExactlyInAnyOrder(
                "attendance_changes",
                "attendances",
                "bulletin_post_edits",
                "bulletin_posts",
                "bunq_connection",
                "calendar_link_attendance_states",
                "calendar_link_event_types",
                "calendar_links",
                "event_audience",
                "event_position_targets",
                "event_references",
                "event_type_position_targets",
                "event_types",
                "events",
                "flyway_tenant_schema_history",
                "match_feed",
                "match_feed_matches",
                "member_payment_aliases",
                "member_photos",
                "member_profiles",
                "money_pool_settings",
                "out_of_pocket_expenses",
                "payment_receipts",
                "positions",
                "substitute_attendances",
                "substitutes",
                "team_settings",
                "transactions",
            )
        }
    }
}
