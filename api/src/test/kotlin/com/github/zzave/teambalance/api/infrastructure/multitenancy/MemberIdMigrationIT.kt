package com.github.zzave.teambalance.api.infrastructure.multitenancy

import com.github.zzave.teambalance.api.TeamBalanceIT
import io.kotest.assertions.throwables.shouldThrow
import io.kotest.matchers.collections.shouldContainExactlyInAnyOrder
import io.kotest.matchers.shouldBe
import io.kotest.matchers.string.shouldContain
import org.flywaydb.core.Flyway
import org.flywaydb.core.api.FlywayException
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.dao.DuplicateKeyException
import org.springframework.jdbc.core.ConnectionCallback
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.jdbc.datasource.DriverManagerDataSource
import javax.sql.DataSource

private const val DB = "member_id_migration"
private const val TEAM_A = "a1000000-0000-0000-0000-00000000000a"
private const val TEAM_B = "a1000000-0000-0000-0000-00000000000b"
private const val SCHEMA_A = "mid_team_a"
private const val SCHEMA_B = "mid_team_b"

// Accounts. SHARED is a Member of both Teams.
private const val SHARED = "a2000000-0000-0000-0000-000000000001"
private const val OTHER = "a2000000-0000-0000-0000-000000000002"
private const val REMOVED = "a2000000-0000-0000-0000-000000000003"
private const val NO_PROFILE = "a2000000-0000-0000-0000-000000000004"
private const val PLATFORM_ADMIN = "a2000000-0000-0000-0000-000000000005"

// The rehearsal checks of the migration, as the human runs them on a copy of production (one psql session, the three
// statements in order). Pre: per tenant schema and column, how many values are the Account id of a Member of that Team,
// and how many are not. Post: per tenant schema and column, how many values are the id of a Member of that Team, and
// how many are not. The "no match" counts must be equal before and after, and those are the Platform Admins' Account
// ids (Act-as actors), which have no Member.
private fun rehearsalCheck(table: String, columns: String, joinColumn: String): List<String> = listOf(
    "CREATE TEMP TABLE $table (schema_name text, col text, total bigint, matches bigint, no_match bigint)",
    """
    DO ${'$'}${'$'}
    DECLARE t record; c record;
    BEGIN
      FOR t IN SELECT id, schema_name FROM public.teams WHERE schema_name IN (SELECT nspname FROM pg_namespace) LOOP
        FOR c IN SELECT * FROM (VALUES $columns) AS v(tbl, col) LOOP
          EXECUTE format(
            'INSERT INTO $table SELECT %L, %L, count(*), count(m.id), count(*) - count(m.id) ' ||
            'FROM %I.%I x LEFT JOIN public.team_members m ON m.team_id = %L AND m.$joinColumn = x.%I WHERE x.%I IS NOT NULL',
            t.schema_name, c.tbl || '.' || c.col, t.schema_name, c.tbl, t.id, c.col, c.col);
        END LOOP;
      END LOOP;
    END ${'$'}${'$'};
    """.trimIndent(),
    "SELECT schema_name, col, total, matches, no_match FROM $table ORDER BY 1, 2",
)

// (table, old Account-id column, new Member-id column) of the 13 pairs V032 adds.
private val PAIRS = listOf(
    Triple("attendances", "user_id", "member_id"), Triple("attendances", "changed_by", "changed_by_member_id"),
    Triple("event_audience", "user_id", "member_id"), Triple("member_profiles", "user_id", "member_id"),
    Triple("member_photos", "user_id", "member_id"), Triple("member_payment_aliases", "user_id", "member_id"),
    Triple("out_of_pocket_expenses", "paid_by", "paid_by_member_id"),
    Triple("substitute_attendances", "changed_by", "changed_by_member_id"),
    Triple("events", "created_by", "created_by_member_id"), Triple("substitutes", "created_by", "created_by_member_id"),
    Triple("bulletin_posts", "author_id", "author_member_id"), Triple("bulletin_post_edits", "editor_id", "editor_member_id"),
    Triple("bunq_connection", "connected_by", "connected_by_member_id"),
)
private val PRE_COLUMNS = PAIRS.joinToString(",") { (t, old, _) -> "('$t','$old')" }
private val POST_COLUMNS = PAIRS.joinToString(",") { (t, _, new) -> "('$t','$new')" }

private val PRE_CHECK = rehearsalCheck("member_id_precheck", PRE_COLUMNS, "user_id")
private val POST_CHECK = rehearsalCheck("member_id_postcheck", POST_COLUMNS, "id")

// After V033 the tables whose key moved to the Member id hold exactly these constraints, sorted by table and name.
private val KEYS = listOf(
    Triple("attendances", "attendances_event_id_member_id_key", "u"),
    Triple("event_audience", "event_audience_pkey", "p"),
    Triple("member_photos", "member_photos_pkey", "p"),
    Triple("member_profiles", "member_profiles_pkey", "p"),
)

/**
 * ADR-0051: the migration that gives every Member its own id rewrites 13 tenant columns. This runs the real
 * migrations the way a deploy does, on a database of its own: platform at V20 and every tenant schema at V31, with a
 * Team of every shape in them, then platform V21 and tenant V32. A row that is lost, or points at the wrong Member
 * afterwards, is a wrong owner on production data, so each column is compared with the Member it must name.
 *
 * Two Teams share one Account (SHARED), so the same Account id has to become two different Member ids. REMOVED is an
 * inactive Member whose rows must stay. NO_PROFILE is a Member with no profile row. PLATFORM_ADMIN has no Member:
 * its Account id is what Act-as writes as actor, and it must stay as it is.
 */
class MemberIdMigrationIT : TeamBalanceIT() {

    @Autowired
    lateinit var dataSource: DataSource

    @Autowired
    lateinit var jdbcTemplate: JdbcTemplate

    private lateinit var db: JdbcTemplate
    private lateinit var scratch: DataSource

    private fun migratedToOld() {
        jdbcTemplate.execute("DROP DATABASE IF EXISTS $DB WITH (FORCE)")
        jdbcTemplate.execute("CREATE DATABASE $DB")
        val url = TeamBalanceIT.postgres.jdbcUrl.substringBeforeLast('/') + "/$DB"
        scratch = DriverManagerDataSource(url, TeamBalanceIT.postgres.username, TeamBalanceIT.postgres.password)
        db = JdbcTemplate(scratch)

        platform("20")
        listOf(SCHEMA_A, SCHEMA_B).forEach { schema ->
            db.execute("CREATE SCHEMA $schema")
            tenant(schema, "31")
        }
        seedPlatform()
        seedTenant(SCHEMA_A, withBunq = true)
        seedTenant(SCHEMA_B, withBunq = false)
    }

    private fun platform(target: String?) = Flyway.configure()
        .dataSource(scratch)
        .schemas("public")
        .locations("classpath:db/migration")
        .baselineOnMigrate(true)
        .baselineVersion("0")
        .also { if (target != null) it.target(target) }
        .load()
        .migrate()

    private fun tenant(schema: String, target: String?) = Flyway.configure()
        .dataSource(scratch)
        .schemas(schema)
        .locations("classpath:db/tenant-migration")
        .table("flyway_tenant_schema_history")
        .baselineOnMigrate(true)
        .baselineVersion("0")
        .also { if (target != null) it.target(target) }
        .load()
        .migrate()

    private fun seedPlatform() {
        listOf(SHARED, OTHER, REMOVED, NO_PROFILE, PLATFORM_ADMIN).forEachIndexed { i, id ->
            db.update("INSERT INTO public.users (id, email, display_name) VALUES (?::uuid, ?, ?)", id, "mid-$i@test.com", "User $i")
        }
        db.update("INSERT INTO public.teams (id, name, slug, schema_name) VALUES (?::uuid, 'Team A', 'mid-a', ?)", TEAM_A, SCHEMA_A)
        db.update("INSERT INTO public.teams (id, name, slug, schema_name) VALUES (?::uuid, 'Team B', 'mid-b', ?)", TEAM_B, SCHEMA_B)
        // Both Teams hold every shape; SHARED is a Member of both, so one Account id becomes two Member ids.
        listOf(TEAM_A, TEAM_B).forEach { team ->
            listOf(SHARED to true, OTHER to true, REMOVED to false, NO_PROFILE to true).forEach { (user, active) ->
                db.update(
                    "INSERT INTO public.team_members (team_id, user_id, role, active) VALUES (?::uuid, ?::uuid, 'USER', ?)",
                    team, user, active,
                )
            }
        }
    }

    /**
     * Every Member-keyed column holds the Account id of a different person, so a wrong mapping shows. The rows are
     * keyed to the Account ids as the pre-migration code wrote them. PLATFORM_ADMIN appears only as an actor.
     */
    private fun seedTenant(schema: String, withBunq: Boolean) {
        val type = db.queryForObject("SELECT id FROM $schema.event_types ORDER BY id LIMIT 1", Long::class.java)!!
        db.update(
            "INSERT INTO $schema.events (event_type_id, title, start_time, created_by) VALUES (?, 'E1', now(), ?::uuid)",
            type, SHARED,
        )
        db.update(
            "INSERT INTO $schema.events (event_type_id, title, start_time, created_by) VALUES (?, 'E2', now(), ?::uuid)",
            type, PLATFORM_ADMIN,
        )
        val e1 = db.queryForObject("SELECT id FROM $schema.events WHERE title = 'E1'", Long::class.java)!!
        val e2 = db.queryForObject("SELECT id FROM $schema.events WHERE title = 'E2'", Long::class.java)!!

        // OTHER answers E1 (set by SHARED), SHARED answers E1 (self), REMOVED answered E2 (set by PLATFORM_ADMIN under Act-as).
        listOf(Triple(e1, OTHER, SHARED), Triple(e1, SHARED, SHARED), Triple(e2, REMOVED, PLATFORM_ADMIN)).forEach { (e, user, by) ->
            db.update(
                "INSERT INTO $schema.attendances (event_id, user_id, state, changed_by) VALUES (?, ?::uuid, 'ATTENDING', ?::uuid)",
                e, user, by,
            )
        }
        db.update("INSERT INTO $schema.event_audience (event_id, user_id) VALUES (?, ?::uuid), (?, ?::uuid)", e1, SHARED, e1, OTHER)

        listOf(SHARED, OTHER, REMOVED).forEach { user ->
            db.update("INSERT INTO $schema.member_profiles (user_id, display_name) VALUES (?::uuid, ?)", user, "Name of $user")
        } // NO_PROFILE has none, on purpose.
        db.update("INSERT INTO $schema.member_photos (user_id, image, version) VALUES (?::uuid, '\\x01', 'v1')", OTHER)
        db.update(
            "INSERT INTO $schema.member_payment_aliases (id, user_id, name) VALUES (gen_random_uuid(), ?::uuid, ?)",
            OTHER, "alias-$schema",
        )

        // Recorded by one Member, paid by another: the payer is what the column holds.
        db.update(
            "INSERT INTO $schema.out_of_pocket_expenses (id, paid_by, amount_cents, paid_on, description) " +
                "VALUES (gen_random_uuid(), ?::uuid, 1250, current_date, 'Balls')",
            REMOVED,
        )
        db.update("INSERT INTO $schema.substitutes (id, name, created_by) VALUES (gen_random_uuid(), 'Sam', ?::uuid)", NO_PROFILE)
        db.update(
            "INSERT INTO $schema.substitute_attendances (event_id, substitute_id, state, changed_by) " +
                "SELECT ?, id, 'ATTENDING', ?::uuid FROM $schema.substitutes",
            e1, OTHER,
        )
        db.update(
            "INSERT INTO $schema.bulletin_posts (id, markdown, author_id, posted_at) VALUES (gen_random_uuid(), 'Hi', ?::uuid, now())",
            SHARED,
        )
        // The editor is a Platform Admin acting as the Team: no Member, so no mapping.
        db.update(
            "INSERT INTO $schema.bulletin_post_edits (post_id, editor_id, edited_at) SELECT id, ?::uuid, now() FROM $schema.bulletin_posts",
            PLATFORM_ADMIN,
        )
        if (withBunq) {
            db.update(
                "INSERT INTO $schema.bunq_connection (id, bunq_account_id, connected_at, access_token_encrypted, connected_by) " +
                    "VALUES (1, 'acc', now(), 'x', ?::uuid)",
                OTHER,
            )
        }
        // Calendar links belong to the Account's access: untouched.
        db.update(
            "INSERT INTO $schema.calendar_links (id, user_id, token_hash, token_encrypted, expires_at) " +
                "VALUES (gen_random_uuid(), ?::uuid, ?, 'enc', now() + interval '1 day')",
            SHARED, "hash-$schema",
        )
    }

    private fun member(team: String, account: String): String =
        db.queryForObject(
            "SELECT id::text FROM public.team_members WHERE team_id = ?::uuid AND user_id = ?::uuid",
            String::class.java, team, account,
        )!!

    /** The values of [column] in [schema].[table], sorted, as text. */
    private fun values(schema: String, table: String, column: String): List<String> =
        db.queryForList("SELECT $column::text FROM $schema.$table ORDER BY 1", String::class.java).filterNotNull()

    /** Row counts of every tenant table, so a deleted or duplicated row is caught whatever table it was in. */
    private fun counts(schema: String): Map<String, Long> =
        db.queryForList(
            "SELECT table_name FROM information_schema.tables WHERE table_schema = ? AND table_type = 'BASE TABLE' " +
                "AND table_name <> 'flyway_tenant_schema_history' ORDER BY 1",
            String::class.java, schema,
        ).filterNotNull().associateWith { db.queryForObject("SELECT count(*) FROM $schema.$it", Long::class.java)!! }

    private data class Counts(val total: Long, val matches: Long, val noMatch: Long)

    /** Runs a rehearsal script in one connection (its temp table lives there) and returns its last statement's rows. */
    private fun rehearsal(statements: List<String>): Map<String, Counts> = db.execute(
        ConnectionCallback { connection ->
            connection.createStatement().use { st ->
                statements.dropLast(1).forEach { st.execute(it) }
                val rows = linkedMapOf<String, Counts>()
                st.executeQuery(statements.last()).use { rs ->
                    while (rs.next()) rows["${rs.getString(1)} ${rs.getString(2)}"] = Counts(rs.getLong(3), rs.getLong(4), rs.getLong(5))
                }
                rows
            }
        },
    )!!

    /** Platform at V21, both tenants at V32: the state the AM-1a revision leaves. */
    private fun migratedTo32() {
        migratedToOld()
        platform(null)
        listOf(SCHEMA_A, SCHEMA_B).forEach { tenant(it, "32") }
    }

    /** As if a write of the previous revision had slipped past the trigger: a new column that holds an Account id. */
    private fun plantAccountId() {
        db.update("ALTER TABLE $SCHEMA_A.events DISABLE TRIGGER USER")
        db.update("UPDATE $SCHEMA_A.events SET created_by_member_id = ?::uuid WHERE title = 'E1'", SHARED)
    }

    private fun triggers(schema: String): List<String> =
        db.queryForList(
            "SELECT c.relname || '.' || g.tgname FROM pg_trigger g JOIN pg_class c ON c.oid = g.tgrelid " +
                "JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = ? AND NOT g.tgisinternal ORDER BY 1",
            String::class.java, schema,
        ).filterNotNull()

    private fun syncFunctions(schema: String): Long =
        db.queryForObject(
            "SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace " +
                "WHERE n.nspname = ? AND p.proname = 'member_id_sync'",
            Long::class.java, schema,
        )!!

    private fun schemaColumns(schema: String): List<String> =
        db.queryForList(
            "SELECT table_name || '.' || column_name FROM information_schema.columns WHERE table_schema = ? ORDER BY 1",
            String::class.java, schema,
        ).filterNotNull()

    /** The four constraints that V033 builds on the Member id, as (table, name, type). */
    private fun keys(schema: String): List<Triple<String, String, String>> =
        db.query(
            "SELECT c.conrelid::regclass::text, c.conname, c.contype::text FROM pg_constraint c " +
                "JOIN pg_namespace n ON n.oid = c.connamespace WHERE n.nspname = ? AND c.conname IN " +
                "('attendances_event_id_member_id_key', 'event_audience_pkey', 'member_photos_pkey', 'member_profiles_pkey') ORDER BY 1, 2",
            { rs, _ -> Triple(rs.getString(1).substringAfter('.'), rs.getString(2), rs.getString(3)) },
            schema,
        )

    init {
        test("every Member-keyed column names the Member of that Team, rows are kept, calendar links keep the Account") {
            migratedToOld()
            val before = mapOf(SCHEMA_A to counts(SCHEMA_A), SCHEMA_B to counts(SCHEMA_B))
            val oldBefore = listOf(SCHEMA_A, SCHEMA_B).associateWith { schema ->
                PAIRS.map { (t, old, _) -> "$t.$old" to values(schema, t, old) }
            }

            platform(null)
            listOf(SCHEMA_A, SCHEMA_B).forEach { tenant(it, "32") }

            // Same rows, table by table. V033 adds attendance_changes, which was not there before.
            mapOf(SCHEMA_A to counts(SCHEMA_A), SCHEMA_B to counts(SCHEMA_B))
                .mapValues { it.value - "attendance_changes" } shouldBe before

            val a = { account: String -> member(TEAM_A, account) }
            val b = { account: String -> member(TEAM_B, account) }
            // The shared Account is a different Member in each Team.
            (a(SHARED) == b(SHARED)) shouldBe false

            fun check(schema: String, table: String, column: String, expected: List<String>) =
                values(schema, table, column) shouldContainExactlyInAnyOrder expected

            // The old columns are untouched: the revision before this one still reads them.
            listOf(SCHEMA_A, SCHEMA_B).forEach { schema ->
                PAIRS.map { (t, old, _) -> "$t.$old" to values(schema, t, old) } shouldBe oldBefore.getValue(schema)
            }

            listOf(SCHEMA_A to a, SCHEMA_B to b).forEach { (schema, of) ->
                check(schema, "attendances", "member_id", listOf(of(OTHER), of(SHARED), of(REMOVED)))
                // Set by: SHARED twice (a Member), PLATFORM_ADMIN once (no Member: unchanged).
                check(schema, "attendances", "changed_by_member_id", listOf(of(SHARED), of(SHARED), PLATFORM_ADMIN))
                check(schema, "event_audience", "member_id", listOf(of(SHARED), of(OTHER)))
                check(schema, "member_profiles", "member_id", listOf(of(SHARED), of(OTHER), of(REMOVED)))
                check(schema, "member_photos", "member_id", listOf(of(OTHER)))
                check(schema, "member_payment_aliases", "member_id", listOf(of(OTHER)))
                check(schema, "out_of_pocket_expenses", "paid_by_member_id", listOf(of(REMOVED)))
                check(schema, "substitute_attendances", "changed_by_member_id", listOf(of(OTHER)))
                check(schema, "events", "created_by_member_id", listOf(of(SHARED), PLATFORM_ADMIN))
                check(schema, "substitutes", "created_by_member_id", listOf(of(NO_PROFILE)))
                check(schema, "bulletin_posts", "author_member_id", listOf(of(SHARED)))
                check(schema, "bulletin_post_edits", "editor_member_id", listOf(PLATFORM_ADMIN))
                // Calendar links name the Account, not the Member.
                check(schema, "calendar_links", "user_id", listOf(SHARED))
            }
            // Only Team A has a Bunq connection.
            check(SCHEMA_A, "bunq_connection", "connected_by_member_id", listOf(a(OTHER)))
        }

        test("the rehearsal pre-check and post-check queries agree: no value is lost, the unmatched ones are the Platform Admin's") {
            migratedToOld()
            val pre = rehearsal(PRE_CHECK)
            platform(null)
            listOf(SCHEMA_A, SCHEMA_B).forEach { tenant(it, "32") }
            val post = rehearsal(POST_CHECK)

            // The pre-check names the old columns, the post-check their new twins: compare pair by pair.
            listOf(SCHEMA_A, SCHEMA_B).forEach { schema ->
                PAIRS.forEach { (t, old, new) -> post.getValue("$schema $t.$new") shouldBe pre.getValue("$schema $t.$old") }
            }
            // Per schema: events.created_by, attendances.changed_by and the edit's editor_id hold PLATFORM_ADMIN.
            pre.filterValues { it.noMatch > 0 }.mapValues { it.value.noMatch } shouldBe
                listOf(SCHEMA_A, SCHEMA_B).flatMap { schema ->
                    listOf("events.created_by", "attendances.changed_by", "bulletin_post_edits.editor_id").map { "$schema $it" to 1L }
                }.toMap()
            pre.getValue("$SCHEMA_A attendances.user_id").let { it.total to it.matches } shouldBe (3L to 3L)
        }

        // V033, contract: the Account-id columns, the sync triggers and their function are gone; the new columns stay.
        test("contract: rows and Member ids are unchanged, the old columns and triggers are gone, the keys are in place") {
            migratedTo32()
            val newValues = { schema: String -> PAIRS.map { (t, _, new) -> "$t.$new" to values(schema, t, new) } }
            val before = listOf(SCHEMA_A, SCHEMA_B).associateWith { counts(it) to newValues(it) }

            listOf(SCHEMA_A, SCHEMA_B).forEach { tenant(it, null) }

            listOf(SCHEMA_A, SCHEMA_B).forEach { schema ->
                (counts(schema) to newValues(schema)) shouldBe before.getValue(schema)
                PAIRS.forEach { (t, old, _) ->
                    db.queryForObject(
                        "SELECT count(*) FROM information_schema.columns WHERE table_schema = ? AND table_name = ? AND column_name = ?",
                        Long::class.java, schema, t, old,
                    ) shouldBe 0L
                }
                triggers(schema) shouldBe emptyList()
                syncFunctions(schema) shouldBe 0L
                // The keys, by name and type: skipping any ADD CONSTRAINT ... USING INDEX turns this red.
                keys(schema) shouldBe KEYS
                // A second row for the same Member is refused.
                val e1 = db.queryForObject("SELECT id FROM $schema.events WHERE title = 'E1'", Long::class.java)!!
                val member = member(if (schema == SCHEMA_A) TEAM_A else TEAM_B, OTHER)
                listOf(
                    "INSERT INTO $schema.attendances (event_id, member_id, state, changed_by_member_id) " +
                        "VALUES ($e1, '$member', 'ABSENT', '$member')",
                    "INSERT INTO $schema.event_audience (event_id, member_id) VALUES ($e1, '$member')",
                    "INSERT INTO $schema.member_profiles (member_id, display_name) VALUES ('$member', 'Again')",
                    "INSERT INTO $schema.member_photos (member_id, image, version) VALUES ('$member', '\\x01', 'v2')",
                ).forEach { sql -> shouldThrow<DuplicateKeyException> { db.execute(sql) } }
            }
        }

        test("contract: a new-column value that is still an Account id is repaired to the Member id") {
            migratedTo32()
            plantAccountId()

            listOf(SCHEMA_A, SCHEMA_B).forEach { tenant(it, null) }

            db.queryForObject("SELECT created_by_member_id::text FROM $SCHEMA_A.events WHERE title = 'E1'", String::class.java) shouldBe
                member(TEAM_A, SHARED)
        }

        test("contract: a pair whose old column is not the Account of its new column stops the boot and leaves the schema as it was") {
            migratedTo32()
            // Planted by hand with the triggers off: the repair pass does not touch it (the new column is a Member id).
            db.update("ALTER TABLE $SCHEMA_A.events DISABLE TRIGGER USER")
            db.update("UPDATE $SCHEMA_A.events SET created_by = ?::uuid WHERE title = 'E1'", OTHER)
            // A repairable value in another pair (old = new = an Account id): it must be unchanged after the failed V033.
            db.update("ALTER TABLE $SCHEMA_A.substitutes DISABLE TRIGGER USER")
            db.update("UPDATE $SCHEMA_A.substitutes SET created_by = ?::uuid, created_by_member_id = ?::uuid", SHARED, SHARED)
            val shape = { schema: String -> Triple(schemaColumns(schema), triggers(schema), keys(schema)) to syncFunctions(schema) }
            val newValues = { schema: String ->
                PAIRS.map { (t, old, new) -> "$t.$old/$new" to (values(schema, t, old) to values(schema, t, new)) }
            }
            val before = shape(SCHEMA_A) to newValues(SCHEMA_A)

            val failure = shouldThrow<FlywayException> { tenant(SCHEMA_A, null) }

            failure.message!! shouldContain "events.created_by"
            (shape(SCHEMA_A) to newValues(SCHEMA_A)) shouldBe before
            db.queryForObject(
                "SELECT max(version::int) FROM $SCHEMA_A.flyway_tenant_schema_history WHERE success",
                Int::class.java,
            ) shouldBe 32
        }

        test("contract: a mismatched pair whose new column is a repairable Account id also stops the boot (guard runs before the repair)") {
            migratedTo32()
            // Old = another Account, new = the Account id of SHARED (repairable). The repair would turn the new column
            // into the Member id and the trigger would then rewrite the old column, hiding the mismatch from the guard.
            db.update("ALTER TABLE $SCHEMA_A.events DISABLE TRIGGER USER")
            db.update("UPDATE $SCHEMA_A.events SET created_by = ?::uuid, created_by_member_id = ?::uuid WHERE title = 'E1'", OTHER, SHARED)
            db.update("ALTER TABLE $SCHEMA_A.events ENABLE TRIGGER USER") // active, as in production
            val newValues = { PAIRS.map { (t, old, new) -> "$t.$old/$new" to (values(SCHEMA_A, t, old) to values(SCHEMA_A, t, new)) } }
            val before = newValues()

            shouldThrow<FlywayException> { tenant(SCHEMA_A, null) }.message!! shouldContain "events.created_by"

            newValues() shouldBe before
        }

        test("legacy_account_id holds the Account id of every Member that existed, and nothing else") {
            migratedToOld()
            platform(null)

            db.queryForObject("SELECT count(*) FROM public.team_members WHERE legacy_account_id IS NULL", Long::class.java) shouldBe 0L
            db.queryForObject("SELECT count(*) FROM public.team_members WHERE legacy_account_id <> user_id", Long::class.java) shouldBe 0L
            // The inactive Member keeps it too: a top-up it made before it left still names that id.
            db.queryForObject(
                "SELECT legacy_account_id::text FROM public.team_members WHERE team_id = ?::uuid AND user_id = ?::uuid",
                String::class.java, TEAM_A, REMOVED,
            ) shouldBe REMOVED
            // A Member created after the migration (a rejoin) never gets one.
            db.update("INSERT INTO public.team_members (team_id, user_id, role) VALUES (?::uuid, ?::uuid, 'USER')", TEAM_B, PLATFORM_ADMIN)
            db.queryForObject(
                "SELECT legacy_account_id FROM public.team_members WHERE team_id = ?::uuid AND user_id = ?::uuid",
                String::class.java, TEAM_B, PLATFORM_ADMIN,
            ) shouldBe null
        }
    }
}
