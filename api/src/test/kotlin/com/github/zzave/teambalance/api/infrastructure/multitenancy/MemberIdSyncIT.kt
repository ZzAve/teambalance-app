package com.github.zzave.teambalance.api.infrastructure.multitenancy

import com.github.zzave.teambalance.api.TeamBalanceIT
import io.kotest.matchers.shouldBe
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.jdbc.core.JdbcTemplate

private const val SCHEMA = "member_sync_it"
private const val TEAM = "a4000000-0000-0000-0000-00000000000a"
private const val OTHER_TEAM = "a4000000-0000-0000-0000-00000000000b"
private const val OTHER_SCHEMA = "member_sync_it_two"
private const val LISA = "a4000000-0000-0000-0000-000000000001"
private const val ADMIN = "a4000000-0000-0000-0000-000000000002"
private const val STRANGER = "a4000000-0000-0000-0000-000000000003" // an Account with no Member: a Platform Admin acting as
private const val SUB = "a4000000-0000-0000-0000-0000000000d1"
private const val POST = "a4000000-0000-0000-0000-0000000000b1"

/** One Account-id column, its Member-id twin, and the other columns an insert into the table needs. */
private class ColumnPair(val table: String, val old: String, val new: String, val fixed: String) {
    val label get() = "$table.$old"

    // The rows of the base fixture (referenced by other tables) are left alone.
    val rows get() = when (table) {
        "substitutes" -> "id <> '$SUB'"
        "bulletin_posts" -> "id <> '$POST'"
        "events" -> "title <> 'Base'"
        else -> "true"
    }
}

// `fixed` is "column, column / value, value" with SQL literals; person columns of the table that are not under test are
// given in the old style (an Account id), so the trigger of that pair fills the new one.
private val PAIRS = listOf(
    ColumnPair(
        "attendances", "user_id", "member_id",
        "event_id, state, changed_by / (SELECT min(id) FROM %s.events), 'ATTENDING', '$ADMIN'",
    ),
    ColumnPair(
        "attendances", "changed_by", "changed_by_member_id",
        "event_id, state, user_id / (SELECT min(id) FROM %s.events), 'ATTENDING', '$ADMIN'",
    ),
    ColumnPair("event_audience", "user_id", "member_id", "event_id / (SELECT min(id) FROM %s.events)"),
    ColumnPair("member_profiles", "user_id", "member_id", "display_name / 'Name'"),
    ColumnPair("member_photos", "user_id", "member_id", "image, version / '\\x01', 'v1'"),
    ColumnPair("member_payment_aliases", "user_id", "member_id", "id, name / gen_random_uuid(), 'alias'"),
    ColumnPair(
        "out_of_pocket_expenses", "paid_by", "paid_by_member_id",
        "id, amount_cents, paid_on, description / gen_random_uuid(), 1, current_date, 'd'",
    ),
    ColumnPair(
        "substitute_attendances", "changed_by", "changed_by_member_id",
        "event_id, substitute_id, state / (SELECT min(id) FROM %s.events), '$SUB', 'ATTENDING'",
    ),
    ColumnPair(
        "events", "created_by", "created_by_member_id",
        "event_type_id, title, start_time / (SELECT min(id) FROM %s.event_types), 'T', now()",
    ),
    ColumnPair("substitutes", "created_by", "created_by_member_id", "id, name / gen_random_uuid(), 'Sam'"),
    ColumnPair("bulletin_posts", "author_id", "author_member_id", "id, markdown, posted_at / gen_random_uuid(), 'Hi', now()"),
    ColumnPair("bulletin_post_edits", "editor_id", "editor_member_id", "post_id, edited_at / '$POST', now()"),
    ColumnPair(
        "bunq_connection", "connected_by", "connected_by_member_id",
        "id, bunq_account_id, connected_at, access_token_encrypted / 1, 'a', now(), 'x'",
    ),
)

/**
 * ADR-0051, expand step: every Account-id column has a Member-id twin and a BEFORE INSERT OR UPDATE trigger keeps the two
 * equal. The revision before this one writes only the old column and the new one writes only the new one; both must find
 * the other column filled, in the Team that owns the schema of the row.
 */
class MemberIdSyncIT : TeamBalanceIT() {

    @Autowired
    lateinit var jdbcTemplate: JdbcTemplate

    @Autowired
    lateinit var tenantSchemaAdapter: TenantSchemaAdapter

    private lateinit var lisa: String
    private lateinit var admin: String

    private fun member(team: String, account: String) =
        jdbcTemplate.queryForObject(
            "SELECT id::text FROM public.team_members WHERE team_id = ?::uuid AND user_id = ?::uuid",
            String::class.java, team, account,
        )!!

    private fun seed() {
        tenantSchemaAdapter.provisionPlatformSchema()
        jdbcTemplate.execute("DROP SCHEMA IF EXISTS $SCHEMA CASCADE")
        tenantSchemaAdapter.provisionTenantSchema(SCHEMA)
        jdbcTemplate.update("INSERT INTO public.teams (id, name, slug, schema_name) VALUES (?::uuid, 'Sync', 'sync-it', ?)", TEAM, SCHEMA)
        jdbcTemplate.update(
            "INSERT INTO public.teams (id, name, slug, schema_name) VALUES (?::uuid, 'Sync two', 'sync-it-two', ?)",
            OTHER_TEAM, OTHER_SCHEMA,
        )
        listOf(LISA, ADMIN, STRANGER).forEachIndexed { i, id ->
            jdbcTemplate.update("INSERT INTO public.users (id, email, display_name) VALUES (?::uuid, ?, ?)", id, "sync-$i@test.com", "U$i")
        }
        listOf(OTHER_TEAM to LISA, TEAM to LISA, TEAM to ADMIN).forEach { (team, user) ->
            jdbcTemplate.update("INSERT INTO public.team_members (team_id, user_id, role) VALUES (?::uuid, ?::uuid, 'USER')", team, user)
        }
        lisa = member(TEAM, LISA)
        admin = member(TEAM, ADMIN)
        jdbcTemplate.update("INSERT INTO $SCHEMA.substitutes (id, name, created_by) VALUES (?::uuid, 'Base', ?::uuid)", SUB, ADMIN)
        jdbcTemplate.update(
            "INSERT INTO $SCHEMA.bulletin_posts (id, markdown, author_id, posted_at) VALUES (?::uuid, 'Base', ?::uuid, now())",
            POST, ADMIN,
        )
        jdbcTemplate.update(
            "INSERT INTO $SCHEMA.events (event_type_id, title, start_time, created_by) " +
                "SELECT min(id), 'Base', now(), ?::uuid FROM $SCHEMA.event_types",
            ADMIN,
        )
    }

    /** Clears the table (the base rows of the other tables stay) and inserts one row with the given person columns. */
    private fun insert(pair: ColumnPair, vararg person: kotlin.Pair<String, String>): Map<String, Any?> {
        val (cols, vals) = pair.fixed.format(SCHEMA).split(" / ")
        val personCols = person.joinToString("") { ", ${it.first}" }
        val personVals = person.joinToString("") { ", '${it.second}'" }
        clear(pair)
        return jdbcTemplate.queryForMap(
            "INSERT INTO $SCHEMA.${pair.table} ($cols$personCols) VALUES ($vals$personVals) " +
                "RETURNING ${pair.old}::text AS old, ${pair.new}::text AS new",
        )
    }

    private fun clear(pair: ColumnPair) = jdbcTemplate.execute("DELETE FROM $SCHEMA.${pair.table} WHERE ${pair.rows}")

    private fun read(pair: ColumnPair): Map<String, Any?> =
        jdbcTemplate.queryForMap("SELECT ${pair.old}::text AS old, ${pair.new}::text AS new FROM $SCHEMA.${pair.table} WHERE ${pair.rows}")

    private fun update(pair: ColumnPair, set: String) = jdbcTemplate.update("UPDATE $SCHEMA.${pair.table} SET $set WHERE ${pair.rows}")

    init {
        beforeSpec { seed() }

        PAIRS.forEach { pair ->
            test("${pair.label}: the revision before this one writes the old column, the new one is filled with the Member id") {
                insert(pair, pair.old to LISA) shouldBe mapOf("old" to LISA, "new" to lisa)
            }

            test("${pair.label}: the new revision writes the new column, the old one is filled with the Account id") {
                insert(pair, pair.new to lisa) shouldBe mapOf("old" to LISA, "new" to lisa)
            }

            test("${pair.label}: an update of either side moves the other, and the new column wins when both change") {
                insert(pair, pair.old to LISA)
                update(pair, "${pair.old} = '$ADMIN'")
                read(pair) shouldBe mapOf("old" to ADMIN, "new" to admin)
                update(pair, "${pair.new} = '$lisa'")
                read(pair) shouldBe mapOf("old" to LISA, "new" to lisa)
                update(pair, "${pair.old} = '$STRANGER', ${pair.new} = '$admin'")
                read(pair) shouldBe mapOf("old" to ADMIN, "new" to admin)
            }

            test("${pair.label}: an id that is no Member (a Platform Admin acting as) is kept as it is on both sides") {
                insert(pair, pair.old to STRANGER) shouldBe mapOf("old" to STRANGER, "new" to STRANGER)
                insert(pair, pair.new to STRANGER) shouldBe mapOf("old" to STRANGER, "new" to STRANGER)
            }
        }

        test("the Member id is the one of the Team that owns the schema, not of another Team of the same Account") {
            val events = PAIRS.first { it.table == "events" }
            insert(events, events.old to LISA)["new"] shouldBe lisa
        }

        test("old-style upserts keep working: ON CONFLICT on the old keys") {
            val schema = SCHEMA
            jdbcTemplate.execute("DELETE FROM $schema.member_profiles")
            repeat(2) {
                jdbcTemplate.update(
                    "INSERT INTO $schema.member_profiles (user_id, display_name) VALUES (?::uuid, 'N$it') " +
                        "ON CONFLICT (user_id) DO UPDATE SET display_name = EXCLUDED.display_name",
                    LISA,
                )
            }
            jdbcTemplate.queryForObject("SELECT count(*) FROM $schema.member_profiles", Long::class.java) shouldBe 1L
            jdbcTemplate.queryForObject("SELECT display_name FROM $schema.member_profiles", String::class.java) shouldBe "N1"

            val event = jdbcTemplate.queryForObject("SELECT min(id) FROM $schema.events", Long::class.java)!!
            jdbcTemplate.execute("DELETE FROM $schema.event_audience")
            repeat(2) {
                jdbcTemplate.update(
                    "INSERT INTO $schema.event_audience (event_id, user_id) VALUES (?, ?::uuid) ON CONFLICT (event_id, user_id) DO NOTHING",
                    event, LISA,
                )
            }
            jdbcTemplate.queryForObject("SELECT count(*) FROM $schema.event_audience", Long::class.java) shouldBe 1L

            jdbcTemplate.execute("DELETE FROM $schema.attendances")
            listOf("ATTENDING" to LISA, "ABSENT" to ADMIN).forEach { (state, actor) ->
                jdbcTemplate.update(
                    "INSERT INTO $schema.attendances (event_id, user_id, state, changed_by) VALUES (?, ?::uuid, ?, ?::uuid) " +
                        "ON CONFLICT (event_id, user_id) DO UPDATE SET state = EXCLUDED.state, changed_by = EXCLUDED.changed_by",
                    event, LISA, state, actor,
                )
            }
            jdbcTemplate.queryForMap(
                "SELECT state, member_id::text AS m, changed_by_member_id::text AS c FROM $schema.attendances",
            ) shouldBe mapOf("state" to "ABSENT", "m" to lisa, "c" to admin)
        }

        test("new-style upserts work: ON CONFLICT on the new keys") {
            jdbcTemplate.execute("DELETE FROM $SCHEMA.member_profiles")
            repeat(2) {
                jdbcTemplate.update(
                    "INSERT INTO $SCHEMA.member_profiles (member_id, display_name) VALUES (?::uuid, 'M$it') " +
                        "ON CONFLICT (member_id) DO UPDATE SET display_name = EXCLUDED.display_name",
                    lisa,
                )
            }
            jdbcTemplate.queryForMap("SELECT user_id::text AS u, display_name AS n FROM $SCHEMA.member_profiles") shouldBe
                mapOf("u" to LISA, "n" to "M1")
        }
    }
}
