package com.github.zzave.teambalance.api.interfaces

import com.github.zzave.teambalance.api.TeamBalanceIT
import com.github.zzave.teambalance.api.domain.model.MemberId
import com.github.zzave.teambalance.api.domain.model.TeamId
import com.github.zzave.teambalance.api.domain.port.TeamMemberRepository
import com.github.zzave.teambalance.api.infrastructure.identity.loginAs
import com.github.zzave.teambalance.api.infrastructure.multitenancy.TenantContext
import com.github.zzave.teambalance.api.infrastructure.multitenancy.TenantSchemaAdapter
import io.kotest.assertions.throwables.shouldThrow
import io.kotest.matchers.collections.shouldContainExactlyInAnyOrder
import io.kotest.matchers.nulls.shouldBeNull
import io.kotest.matchers.shouldBe
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.dao.DataIntegrityViolationException
import org.springframework.http.MediaType
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.ResultActions
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.asyncDispatch
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.status
import tools.jackson.databind.JsonNode
import tools.jackson.module.kotlin.jacksonObjectMapper
import java.time.LocalDate
import java.util.UUID

private const val ADMIN = "e3000000-0000-0000-0000-0000000000a1"
private const val LISA = "e3000000-0000-0000-0000-0000000000a2"
private const val TOM = "e3000000-0000-0000-0000-0000000000a3"
private const val TEAM_ID = "b3000000-0000-0000-0000-0000000000aa"
private const val SCHEMA = "team_accountless_it"

/** ADR-0051: a Member without an Account is a full Member in every rule. */
@AutoConfigureMockMvc
class AccountlessMemberIT : TeamBalanceIT() {

    @Autowired lateinit var mockMvc: MockMvc
    @Autowired lateinit var jdbcTemplate: JdbcTemplate
    @Autowired lateinit var tenantSchemaAdapter: TenantSchemaAdapter
    @Autowired lateinit var teamMemberRepository: TeamMemberRepository

    private val json = jacksonObjectMapper()

    init {
        beforeTest { seedTeam() }

        test("an Admin adds a Member by name, who is listed next to the Members with an Account") {
            add(ADMIN, """{"displayName":"  Sanne de Vries ","shirtNumber":7}""")
                .andExpect(status().isCreated)
                .andExpect(jsonPath("$.displayName").value("Sanne de Vries"))
                .andExpect(jsonPath("$.hasAccount").value(false))
                .andExpect(jsonPath("$.role").value("USER"))
                .andExpect(jsonPath("$.shirtNumber").value(7))
                .andExpect(jsonPath("$.onboarded").value(false))

            roster().map { it["displayName"].asString() to it["hasAccount"].asBoolean() } shouldContainExactlyInAnyOrder listOf(
                "Jan de Vries" to true,
                "Lisa Bakker" to true,
                "Tom Visser" to true,
                "Sanne de Vries" to false,
            )
        }

        test("a Member who is not an Admin cannot add one") {
            val before = roster()

            add(LISA, """{"displayName":"Sanne de Vries"}""").andExpect(status().isForbidden)

            roster() shouldBe before
        }

        test("a taken name or Shirt Number is refused and no Member is added") {
            jdbcTemplate.update("UPDATE $SCHEMA.member_profiles SET shirt_number = 4 WHERE member_id = ?::uuid", memberOf(LISA))
            val before = roster()

            add(ADMIN, """{"displayName":"lisa bakker"}""")
                .andExpect(status().isConflict)
                .andExpect(jsonPath("$.code").value("NAME_TAKEN"))
            add(ADMIN, """{"displayName":"New Person","shirtNumber":4}""")
                .andExpect(status().isConflict)
                .andExpect(jsonPath("$.code").value("NUMBER_TAKEN"))
            add(ADMIN, """{"displayName":" "}""").andExpect(status().isBadRequest)

            roster() shouldBe before
        }

        test("a position that is not this team's is refused and no Member is added") {
            val before = roster()

            add(ADMIN, """{"displayName":"Sanne de Vries","positionId":"${UUID.randomUUID()}"}""")
                .andExpect(status().isNotFound)

            roster() shouldBe before
        }

        test("the database refuses a Member without an Account as Admin") {
            val sanne = addSanne()

            shouldThrow<DataIntegrityViolationException> {
                jdbcTemplate.update("UPDATE public.team_members SET role = 'ADMIN' WHERE id = ?::uuid", sanne)
            }
        }

        test("an Accountless Member cannot become Admin") {
            val sanne = addSanne()

            update(sanne, """{"displayName":"Other Name","role":"ADMIN"}""")
                .andExpect(status().isConflict)
                .andExpect(jsonPath("$.code").value("NO_ACCOUNT"))

            val after = roster().single { it["userId"].asString() == sanne }
            after["role"].asString() shouldBe "USER"
            after["displayName"].asString() shouldBe "Sanne de Vries"
        }

        test("an Admin edits and removes an Accountless Member") {
            val sanne = addSanne()
            val event = insertEvent()
            attend(ADMIN, event, sanne).andExpect(status().isOk)
            val position = read201(call(json(post("/api/positions"), """{"label":"Libero","kind":"PLAYING"}"""), ADMIN))["id"].asString()

            update(sanne, """{"displayName":"Sanne Bakker","role":"USER","positionId":"$position","shirtNumber":8}""")
                .andExpect(status().isOk)
                .andExpect(jsonPath("$.displayName").value("Sanne Bakker"))
                .andExpect(jsonPath("$.position.id").value(position))
                .andExpect(jsonPath("$.shirtNumber").value(8))
                .andExpect(jsonPath("$.hasAccount").value(false))

            call(delete("/api/members/$sanne"), ADMIN).andExpect(status().isNoContent)
            roster().none { it["userId"].asString() == sanne } shouldBe true
        }

        test("an Accountless Member counts on every upcoming event") {
            val event = insertEvent()
            val before = eventDetail(event)
            before["attendances"].size() shouldBe 3

            val sanne = addSanne()

            val after = eventDetail(event)
            val row = after["attendances"].single { it["userId"].asString() == sanne }
            row["state"].asString() shouldBe "NOT_RESPONDED"
            row["hasAccount"].asBoolean() shouldBe false
            after["attendances"].filter { it["userId"].asString() != sanne }.all { it["hasAccount"].asBoolean() } shouldBe true
            after["attendanceSummary"]["notResponded"].asInt() shouldBe 4
        }

        test("another Member sets the attendance of an Accountless Member") {
            val sanne = addSanne()
            val event = insertEvent()

            attend(LISA, event, sanne).andExpect(status().isOk)

            val row = eventDetail(event)["attendances"].single { it["userId"].asString() == sanne }
            row["state"].asString() shouldBe "ATTENDING"
            row["changedBy"].asString() shouldBe memberOf(LISA)
        }

        test("an Accountless Member has payment aliases and pays out-of-pocket expenses") {
            jdbcTemplate.update("UPDATE $SCHEMA.money_pool_settings SET enabled = true WHERE id = 1")
            val sanne = addSanne()

            call(json(post("/api/members/$sanne/payment-aliases"), """{"name":"S. de Vries"}"""), ADMIN)
                .andExpect(status().isCreated)
            call(get("/api/members/$sanne/payment-aliases"), ADMIN)
                .andExpect(status().isOk)
                .andExpect(jsonPath("$.aliases[0].name").value("S. de Vries"))
            call(
                json(
                    post("/api/team/money-pool/out-of-pocket-expenses"),
                    """{"userId":"$sanne","amount":1250,"date":"${LocalDate.now()}","description":"Balls"}""",
                ),
                ADMIN,
            )
                .andExpect(status().isCreated)
                .andExpect(jsonPath("$.memberId").value(sanne))
        }

        test("the adapter lists a Member without an Account") {
            val sanne = UUID.randomUUID()
            jdbcTemplate.update("INSERT INTO public.team_members (id, team_id, role) VALUES (?, ?::uuid, 'USER')", sanne, TEAM_ID)
            jdbcTemplate.update("INSERT INTO $SCHEMA.member_profiles (member_id, display_name) VALUES (?, 'Sanne de Vries')", sanne)
            val team = TeamId(UUID.fromString(TEAM_ID))
            val id = MemberId(sanne)

            TenantContext.set(SCHEMA)
            try {
                val listed = teamMemberRepository.findByTeamId(team).single { it.memberId == id }
                listed.displayName.value shouldBe "Sanne de Vries"
                listed.accountId.shouldBeNull()
                teamMemberRepository.findMembersByIds(team, setOf(id))[id] shouldBe listed
                teamMemberRepository.findDisplayName(team, id)?.value shouldBe "Sanne de Vries"
            } finally {
                TenantContext.clear()
            }
        }
    }

    private fun seedTeam() {
        tenantSchemaAdapter.provisionPlatformSchema()
        tenantSchemaAdapter.provisionTenantSchema(SCHEMA)
        jdbcTemplate.update(
            "INSERT INTO public.teams (id, name, slug, schema_name) VALUES (?::uuid, 'Accountless IT', 'accountless-it', ?) " +
                "ON CONFLICT DO NOTHING",
            TEAM_ID, SCHEMA,
        )
        jdbcTemplate.update("DELETE FROM public.team_members WHERE team_id = ?::uuid", TEAM_ID)
        listOf("member_payment_aliases", "out_of_pocket_expenses", "attendances", "events", "member_profiles", "positions")
            .forEach { jdbcTemplate.update("DELETE FROM $SCHEMA.$it") }
        listOf(Triple(ADMIN, "Jan de Vries", "ADMIN"), Triple(LISA, "Lisa Bakker", "USER"), Triple(TOM, "Tom Visser", "USER"))
            .forEach { (id, name, role) ->
                jdbcTemplate.update(
                    "INSERT INTO public.users (id, email, display_name) VALUES (?::uuid, ?, ?) ON CONFLICT (id) DO NOTHING",
                    id, "$id@accountless.test", name,
                )
                jdbcTemplate.update(
                    "INSERT INTO public.team_members (team_id, user_id, role) VALUES (?::uuid, ?::uuid, ?)",
                    TEAM_ID, id, role,
                )
                jdbcTemplate.update(
                    "INSERT INTO $SCHEMA.member_profiles (member_id, display_name) VALUES (?::uuid, ?)",
                    memberOf(id), name,
                )
            }
    }

    private fun memberOf(account: String) = jdbcTemplate.memberIdOf(account, TEAM_ID)

    private fun insertEvent(): UUID {
        val event = UUID.randomUUID()
        jdbcTemplate.update(
            "INSERT INTO $SCHEMA.events (uuid, event_type_id, title, start_time, end_time, created_by_member_id, created_at, updated_at) " +
                "VALUES (?, (SELECT id FROM $SCHEMA.event_types ORDER BY id LIMIT 1), 'Training', " +
                "'2050-07-01 20:00:00+00', '2050-07-01 22:00:00+00', ?::uuid, now(), now())",
            event, memberOf(ADMIN),
        )
        return event
    }

    private fun add(account: String, body: String) = call(json(post("/api/members"), body), account)

    private fun addSanne(): String {
        return read201(add(ADMIN, """{"displayName":"Sanne de Vries"}"""))["userId"].asString()
    }

    private fun update(member: String, body: String) = call(json(put("/api/members/$member"), body), ADMIN)

    private fun attend(account: String, event: UUID, member: String) =
        call(json(put("/api/events/$event/attendances/$member"), """{"state":"ATTENDING"}"""), account)

    private fun roster(): List<JsonNode> = read(call(get("/api/members"), ADMIN))["members"].toList()

    private fun eventDetail(event: UUID): JsonNode = read(call(get("/api/events/$event"), ADMIN))

    private fun read(result: ResultActions): JsonNode =
        json.readTree(result.andExpect(status().isOk).andReturn().response.contentAsString)

    private fun read201(result: ResultActions): JsonNode =
        json.readTree(result.andExpect(status().isCreated).andReturn().response.contentAsString)

    private fun json(builder: MockHttpServletRequestBuilder, body: String) =
        builder.contentType(MediaType.APPLICATION_JSON).content(body)

    private fun call(builder: MockHttpServletRequestBuilder, account: String): ResultActions {
        val first = mockMvc.perform(builder.with(loginAs(account)))
        val result = first.andReturn()
        return if (result.request.isAsyncStarted) mockMvc.perform(asyncDispatch(result)) else first
    }
}
