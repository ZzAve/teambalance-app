package com.github.zzave.teambalance.api.infrastructure.multitenancy

import com.github.zzave.teambalance.api.TeamBalanceIT
import io.kotest.matchers.shouldBe
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.jdbc.core.JdbcTemplate

private const val SCHEMA = "uuid_columns_guard"

/**
 * ADR-0051 moved 13 tenant columns from the Account id to the Member id. A uuid column added later that names a person
 * has to make the same choice, and a wrong one is silent: the row exists and points at nobody. This spec lists every
 * uuid column of a freshly migrated tenant schema and fails on one that is not classified below. Add the new column
 * to the right list in the same change.
 *
 * - [MEMBER]: holds a Member id (public.team_members.id). The migration test checks these 13 by name.
 * - [ACCOUNT_DROPPED]: the 13 Account-id twins of those, kept by the expand step for the previous revision (a
 *   trigger keeps each equal to its Member column) and dropped by the contract step.
 * - [ACCOUNT]: holds an Account id (public.users.id) on purpose.
 * - [OWN]: the row's own primary key.
 * - [OTHER]: a reference to another tenant row (a position, a substitute, a link, a post) or an opaque group id.
 */
class TenantUuidColumnsClassifiedIT : TeamBalanceIT() {

    @Autowired
    lateinit var jdbcTemplate: JdbcTemplate

    @Autowired
    lateinit var tenantSchemaAdapter: TenantSchemaAdapter

    private val member = setOf(
        "attendances.member_id", "attendances.changed_by_member_id", "event_audience.member_id",
        "member_profiles.member_id", "member_photos.member_id", "member_payment_aliases.member_id",
        "out_of_pocket_expenses.paid_by_member_id", "substitute_attendances.changed_by_member_id",
        "events.created_by_member_id", "substitutes.created_by_member_id", "bulletin_posts.author_member_id",
        "bulletin_post_edits.editor_member_id", "bunq_connection.connected_by_member_id",
        // Added after ADR-0051, so without an Account-id twin.
        "attendance_changes.member_id", "attendance_changes.changed_by_member_id",
    )
    private val accountDropped = setOf(
        "attendances.user_id", "attendances.changed_by", "event_audience.user_id", "member_profiles.user_id",
        "member_photos.user_id", "member_payment_aliases.user_id", "out_of_pocket_expenses.paid_by",
        "substitute_attendances.changed_by", "events.created_by", "substitutes.created_by", "bulletin_posts.author_id",
        "bulletin_post_edits.editor_id", "bunq_connection.connected_by",
    )
    private val account = setOf("calendar_links.user_id")
    private val own = setOf(
        "events.uuid", "attendances.uuid", "event_types.uuid", "transactions.uuid", "positions.id", "substitutes.id",
        "member_payment_aliases.id", "out_of_pocket_expenses.id", "bulletin_posts.id", "calendar_links.id",
    )
    private val other = setOf(
        "events.recurring_group", "member_profiles.position_id", "substitutes.position_id",
        "event_type_position_targets.position_id", "event_position_targets.position_id",
        "substitute_attendances.substitute_id", "calendar_link_event_types.link_id", "calendar_link_attendance_states.link_id",
        "bulletin_post_edits.post_id",
    )

    init {
        test("every uuid column of a tenant schema is classified as Member id, Account id, own id or other reference") {
            jdbcTemplate.execute("DROP SCHEMA IF EXISTS $SCHEMA CASCADE")
            tenantSchemaAdapter.provisionTenantSchema(SCHEMA)

            val found = jdbcTemplate.queryForList(
                "SELECT table_name || '.' || column_name FROM information_schema.columns " +
                    "WHERE table_schema = ? AND data_type = 'uuid'",
                String::class.java,
                SCHEMA,
            ).filterNotNull().toSet()

            val classified = member + accountDropped + account + own + other
            (found - classified).sorted() shouldBe emptyList()
            // A listed column that no longer exists is a stale entry: the lists must not drift from the schema.
            (classified - found).sorted() shouldBe emptyList()
        }
    }
}
