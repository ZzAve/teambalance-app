package com.github.zzave.teambalance.api.interfaces

import com.github.zzave.teambalance.api.TeamBalanceIT
import com.github.zzave.teambalance.api.application.TokenCipher
import com.github.zzave.teambalance.api.application.TokenCipher.Purpose
import com.github.zzave.teambalance.api.domain.model.Photo
import com.github.zzave.teambalance.api.domain.model.TeamId
import com.github.zzave.teambalance.api.domain.model.webpBytes
import com.github.zzave.teambalance.api.infrastructure.config.BunqGrantCipherConfiguration
import com.github.zzave.teambalance.api.infrastructure.identity.loginAs
import com.github.zzave.teambalance.api.infrastructure.multitenancy.TenantSchemaAdapter
import io.kotest.matchers.shouldBe
import org.flywaydb.core.Flyway
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.beans.factory.annotation.Qualifier
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.ResultActions
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.content
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.status
import java.util.UUID
import javax.sql.DataSource

private const val SCHEMA = "mid_api_team"
private const val TEAM = "a3000000-0000-0000-0000-00000000000a"
private const val ADMIN = "a3000000-0000-0000-0000-000000000001"
private const val LISA = "a3000000-0000-0000-0000-000000000002"
private const val OUTSIDER_TOP_UP = "b0000000-0000-0000-0000-000000000002" // the Account id the fake Bunq top-up names
private const val EVENT = "a3000000-0000-0000-0000-0000000000e1"
private const val POST = "a3000000-0000-0000-0000-0000000000b1"
private const val EXPENSE = "a3000000-0000-0000-0000-0000000000c1"
private const val SUBSTITUTE = "a3000000-0000-0000-0000-0000000000d1"

/**
 * ADR-0051, layer 3 of the data safety plan: a Team is built the way production holds it today (tenant schema at V31,
 * rows keyed by the Account id), migrated by the same Flyway run a deploy does, and then read through the real
 * controllers. It answers "does the app still show the same things after the migration", where the migration IT
 * answers "do the columns hold the right ids".
 *
 * The platform schema is already current in this database: the Members get their `legacy_account_id` set by hand,
 * which is what the platform migration does to every Member that exists when it runs.
 */
@AutoConfigureMockMvc
class MemberIdSameAnswersIT : TeamBalanceIT() {

    @Autowired lateinit var mockMvc: MockMvc
    @Autowired lateinit var jdbcTemplate: JdbcTemplate
    @Autowired lateinit var dataSource: DataSource
    @Autowired lateinit var tenantSchemaAdapter: TenantSchemaAdapter

    @Autowired
    @Qualifier(BunqGrantCipherConfiguration.BEAN_NAME)
    lateinit var grantCipher: TokenCipher

    init {
        beforeSpec { seedOldTeamAndMigrate() }

        test("the roster lists every Member under its Member id, with its name, role and photo") {
            val body = get("/api/members", ADMIN).andExpect(status().isOk).andReturn().response.contentAsString
            val members = tools.jackson.module.kotlin.jacksonObjectMapper().readTree(body)["members"]

            members.toList().map { it["userId"].asString() }.toSet() shouldBe setOf(member(ADMIN), member(LISA), member(OUTSIDER_TOP_UP))
            val lisa = members.first { it["userId"].asString() == member(LISA) }
            lisa["displayName"].asString() shouldBe "Lisa Bakker"
            lisa["photoVersion"].asString() shouldBe Photo(webpBytes(64)).version
            members.first { it["userId"].asString() == member(ADMIN) }["role"].asString() shouldBe "ADMIN"
        }

        test("an event shows each answer under the right Member and who set it") {
            get("/api/events/$EVENT", ADMIN)
                .andExpect(status().isOk)
                .andExpect(jsonPath("$.attendances[?(@.userId=='${member(LISA)}')].state").value("ATTENDING"))
                .andExpect(jsonPath("$.attendances[?(@.userId=='${member(LISA)}')].displayName").value("Lisa Bakker"))
                // Set by the Admin, not by herself.
                .andExpect(jsonPath("$.attendances[?(@.userId=='${member(LISA)}')].changedBy").value(member(ADMIN)))
                .andExpect(jsonPath("$.attendances[?(@.userId=='${member(ADMIN)}')].state").value("MAYBE"))
                .andExpect(jsonPath("$.attendances[?(@.userId=='${member(ADMIN)}')].changedBy").value(member(ADMIN)))
                .andExpect(jsonPath("$.attendances[?(@.userId=='${member(OUTSIDER_TOP_UP)}')].state").value("NOT_RESPONDED"))
        }

        test("the caller's own answer is theirs: myState follows the Member, not the Account") {
            get("/api/events/$EVENT", LISA).andExpect(status().isOk).andExpect(jsonPath("$.myState").value("ATTENDING"))
            get("/api/events/$EVENT", ADMIN).andExpect(status().isOk).andExpect(jsonPath("$.myState").value("MAYBE"))
        }

        test("a Team Photo is served under the Member id") {
            get("/api/members/${member(LISA)}/photo?v=${Photo(webpBytes(64)).version}", ADMIN)
                .andExpect(status().isOk)
                .andExpect(content().bytes(webpBytes(64)))
        }

        test("a post names the Member who wrote it") {
            get("/api/bulletin-posts", LISA)
                .andExpect(status().isOk)
                .andExpect(jsonPath("$.posts[?(@.id=='$POST')].authorId").value(member(ADMIN)))
        }

        test("the Money Pool attributes payments to the same Members: by alias, by an old top-up id, and an expense to its payer") {
            // Fake payments: 1005 is a top-up whose description names OUTSIDER_TOP_UP (an Account id, before the migration),
            // 1007 is "Tom Bakker" (LISA's name alias), 1008 is Jan Jansen (ADMIN's IBAN alias).
            get("/api/team/money-pool", ADMIN)
                .andExpect(status().isOk)
                .andExpect(jsonPath("$.payments[?(@.id=='1005')].memberId").value(member(OUTSIDER_TOP_UP)))
                .andExpect(jsonPath("$.payments[?(@.id=='1007')].memberId").value(member(LISA)))
                .andExpect(jsonPath("$.payments[?(@.id=='1008')].memberId").value(member(ADMIN)))
                .andExpect(jsonPath("$.payments[?(@.id=='oop-$EXPENSE')].memberId").value(member(LISA)))
            // The alias list of the owner is still hers.
            get("/api/members/${member(LISA)}/payment-aliases", LISA)
                .andExpect(status().isOk)
                .andExpect(jsonPath("$.aliases.length()").value(1))
        }

        test("a post edit names the Member who edited it") {
            get("/api/bulletin-posts", LISA)
                .andExpect(status().isOk)
                .andExpect(jsonPath("$.posts[?(@.id=='$POST')].edits[0].editorId").value(member(LISA)))
        }

        test("a Substitute's answer names the Member who set it, and the Substitute the Member who listed them") {
            get("/api/events/$EVENT", ADMIN)
                .andExpect(status().isOk)
                .andExpect(jsonPath("$.substitutes[?(@.substituteId=='$SUBSTITUTE')].changedBy").value(member(LISA)))
            // No endpoint shows who listed a Substitute: the column is read from the table.
            column("substitutes", "created_by_member_id", "id = '$SUBSTITUTE'") shouldBe member(ADMIN)
        }

        test("the Bunq connection names the Member who connected it, and the Money Pool still loads with it") {
            column("bunq_connection", "connected_by_member_id", "true") shouldBe member(ADMIN)
            get("/api/team/money-pool", ADMIN).andExpect(status().isOk).andExpect(jsonPath("$.payments").isNotEmpty)
        }

        test("an event's audience holds the Member id") {
            // Nothing reads event_audience yet, so there is no endpoint to ask.
            jdbcTemplate.queryForList("SELECT member_id::text FROM $SCHEMA.event_audience") shouldBe
                listOf(mapOf("member_id" to member(LISA)))
        }

        test("a Member keeps the Account id it had at the migration, which is what old top-up descriptions name") {
            jdbcTemplate.queryForObject(
                "SELECT legacy_account_id::text FROM public.team_members WHERE id = ?::uuid",
                String::class.java,
                member(LISA),
            ) shouldBe LISA
            (member(LISA) == LISA) shouldBe false
        }
    }

    private fun member(account: String): String =
        jdbcTemplate.queryForObject(
            "SELECT id::text FROM public.team_members WHERE team_id = ?::uuid AND user_id = ?::uuid",
            String::class.java,
            TEAM,
            account,
        )!!

    private fun column(table: String, column: String, where: String): String? =
        jdbcTemplate.queryForObject("SELECT $column::text FROM $SCHEMA.$table WHERE $where", String::class.java)

    // The Bunq connection of the old shape: `connected_by` holds the Account id of the Admin who connected.
    private fun connectBunqOld() {
        jdbcTemplate.update(
            "INSERT INTO $SCHEMA.bunq_connection (id, bunq_account_id, access_token_encrypted, connected_by, connected_at) " +
                "VALUES (1, 'test-account', ?, ?::uuid, now())",
            grantCipher.encrypt("fake:test", TokenCipher.aadOf(TeamId(UUID.fromString(TEAM)), Purpose.BUNQ_GRANT)).value,
            ADMIN,
        )
    }

    private fun get(url: String, userId: String): ResultActions = call(MockMvcRequestBuilders.get(url), userId)

    private fun call(builder: MockHttpServletRequestBuilder, userId: String): ResultActions {
        val first = mockMvc.perform(builder.with(loginAs(userId)))
        val result = first.andReturn()
        return if (result.request.isAsyncStarted) mockMvc.perform(MockMvcRequestBuilders.asyncDispatch(result)) else first
    }

    private fun seedOldTeamAndMigrate() {
        tenantSchemaAdapter.provisionPlatformSchema()
        jdbcTemplate.execute("DROP SCHEMA IF EXISTS $SCHEMA CASCADE")
        jdbcTemplate.execute("CREATE SCHEMA $SCHEMA")
        Flyway.configure()
            .dataSource(dataSource)
            .schemas(SCHEMA)
            .locations("classpath:db/tenant-migration")
            .table("flyway_tenant_schema_history")
            .target("31")
            .load()
            .migrate()

        jdbcTemplate.update("DELETE FROM public.team_members WHERE team_id = ?::uuid", TEAM)
        jdbcTemplate.update(
            "INSERT INTO public.teams (id, name, slug, schema_name) " +
                "VALUES (?::uuid, 'Same answers', 'same-answers', ?) ON CONFLICT DO NOTHING",
            TEAM, SCHEMA,
        )
        listOf(ADMIN to "ADMIN", LISA to "USER", OUTSIDER_TOP_UP to "USER").forEachIndexed { i, (id, role) ->
            jdbcTemplate.update(
                "INSERT INTO public.users (id, email, display_name) VALUES (?::uuid, ?, ?) ON CONFLICT (id) DO NOTHING",
                id, "same-answers-$i@test.com", "User $i",
            )
            // What platform migration V21 does to a Member that exists when it runs.
            jdbcTemplate.update(
                "INSERT INTO public.team_members (team_id, user_id, role, onboarded_at, legacy_account_id) " +
                    "VALUES (?::uuid, ?::uuid, ?, now(), ?::uuid)",
                TEAM, id, role, id,
            )
        }

        seedOldRows()

        // The deploy: the same Flyway run the app does at startup.
        tenantSchemaAdapter.provisionTenantSchema(SCHEMA)
    }

    // Rows as the code before this change wrote them: every Member column holds the Account id.
    private fun seedOldRows() {
        val type = jdbcTemplate.queryForObject("SELECT id FROM $SCHEMA.event_types ORDER BY id LIMIT 1", Long::class.java)!!
        jdbcTemplate.update(
            "INSERT INTO $SCHEMA.events (uuid, event_type_id, title, start_time, end_time, created_by) " +
                "VALUES (?::uuid, ?, 'Training', now() + interval '2 days', now() + interval '2 days 2 hours', ?::uuid)",
            EVENT, type, ADMIN,
        )
        listOf(Triple(LISA, "ATTENDING", ADMIN), Triple(ADMIN, "MAYBE", ADMIN)).forEach { (user, state, by) ->
            jdbcTemplate.update(
                "INSERT INTO $SCHEMA.attendances (event_id, user_id, state, changed_by) " +
                    "SELECT id, ?::uuid, ?, ?::uuid FROM $SCHEMA.events WHERE uuid = ?::uuid",
                user, state, by, EVENT,
            )
        }
        listOf(ADMIN to "Admin Adams", LISA to "Lisa Bakker", OUTSIDER_TOP_UP to "Top Upper").forEach { (id, name) ->
            jdbcTemplate.update("INSERT INTO $SCHEMA.member_profiles (user_id, display_name) VALUES (?::uuid, ?)", id, name)
        }
        jdbcTemplate.update(
            "INSERT INTO $SCHEMA.member_photos (user_id, image, version) VALUES (?::uuid, ?, ?)",
            LISA, webpBytes(64), Photo(webpBytes(64)).version,
        )
        jdbcTemplate.update(
            "INSERT INTO $SCHEMA.member_payment_aliases (id, user_id, name) VALUES (gen_random_uuid(), ?::uuid, 'tom bakker')",
            LISA,
        )
        jdbcTemplate.update(
            "INSERT INTO $SCHEMA.member_payment_aliases (id, user_id, iban) VALUES (gen_random_uuid(), ?::uuid, 'DE89370400440532013000')",
            ADMIN,
        )
        jdbcTemplate.update(
            "INSERT INTO $SCHEMA.out_of_pocket_expenses (id, paid_by, amount_cents, paid_on, description) " +
                "VALUES (?::uuid, ?::uuid, 1250, current_date, 'Balls')",
            EXPENSE, LISA,
        )
        jdbcTemplate.update(
            "INSERT INTO $SCHEMA.bulletin_posts (id, markdown, author_id, posted_at) VALUES (?::uuid, 'Welcome', ?::uuid, now())",
            POST, ADMIN,
        )
        jdbcTemplate.update(
            "INSERT INTO $SCHEMA.bulletin_post_edits (post_id, editor_id, edited_at) VALUES (?::uuid, ?::uuid, now())",
            POST, LISA,
        )
        jdbcTemplate.update(
            "INSERT INTO $SCHEMA.event_audience (event_id, user_id) SELECT id, ?::uuid FROM $SCHEMA.events WHERE uuid = ?::uuid",
            LISA, EVENT,
        )
        jdbcTemplate.update(
            "INSERT INTO $SCHEMA.substitutes (id, name, created_by) VALUES (?::uuid, 'Sam Sub', ?::uuid)",
            SUBSTITUTE, ADMIN,
        )
        jdbcTemplate.update(
            "INSERT INTO $SCHEMA.substitute_attendances (event_id, substitute_id, state, changed_by) " +
                "SELECT id, ?::uuid, 'ATTENDING', ?::uuid FROM $SCHEMA.events WHERE uuid = ?::uuid",
            SUBSTITUTE, LISA, EVENT,
        )
        connectBunqOld()
    }
}
