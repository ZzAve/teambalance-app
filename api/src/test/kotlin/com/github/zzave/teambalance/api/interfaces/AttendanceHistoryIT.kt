package com.github.zzave.teambalance.api.interfaces

import com.fasterxml.jackson.databind.JsonNode
import com.fasterxml.jackson.databind.ObjectMapper
import com.github.zzave.teambalance.api.TeamBalanceIT
import com.github.zzave.teambalance.api.infrastructure.identity.loginAs
import com.github.zzave.teambalance.api.infrastructure.multitenancy.TenantSchemaAdapter
import io.kotest.matchers.shouldBe
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.http.MediaType
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders
import org.springframework.test.web.servlet.result.MockMvcResultMatchers
import java.util.UUID

/**
 * Attendance History (ADR-0052) through the real write paths and the read endpoint. Follows BulkAttendIT's
 * setup: the caller's team comes from their own membership, the events live in the `public` schema.
 */
@AutoConfigureMockMvc
class AttendanceHistoryIT : TeamBalanceIT() {

    @Autowired lateinit var mockMvc: MockMvc
    @Autowired lateinit var jdbcTemplate: JdbcTemplate
    @Autowired lateinit var tenantSchemaAdapter: TenantSchemaAdapter

    private val mapper = ObjectMapper()

    init {
        test("taking over a teammate's answer without changing it is a confirmation") {
            val teamId = provisionTeam()
            val jan = joinTeam(teamId, "Jan")
            val lisa = joinTeam(teamId, "Lisa")
            val event = insertEvent(jan)

            answer(lisa, jan, event, "ATTENDING")
            val answered = answer(jan, jan, event, "ATTENDING")

            answered["changedBy"].asText() shouldBe mid(jan)
            val changes = history(lisa, jan, event)
            changes.map { it.summary() } shouldBe listOf(
                "ATTENDING MEMBER Jan true",
                "ATTENDING MEMBER Lisa false",
            )
            changes.first()["setter"]["memberId"].asText() shouldBe mid(jan)
        }

        test("Bulk Attend writes one change per answer it creates") {
            val teamId = provisionTeam()
            val caller = joinTeam(teamId, "Bea")
            val (answered, blankB, blankC) = List(3) { insertEvent(caller) }
            answer(caller, caller, answered, "ABSENT")

            bulk(MockMvcRequestBuilders.post(BATCH_PATH), caller, caller, listOf(answered, blankB, blankC))

            history(caller, caller, blankB).map { it.summary() } shouldBe listOf("ATTENDING MEMBER Bea false")
            history(caller, caller, blankC).map { it.summary() } shouldBe listOf("ATTENDING MEMBER Bea false")
            history(caller, caller, answered).map { it.summary() } shouldBe listOf("ABSENT MEMBER Bea false")
        }

        test("Bulk Attend Undo writes Not Responded and keeps the earlier entries") {
            val teamId = provisionTeam()
            val caller = joinTeam(teamId, "Ursula")
            val teammate = joinTeam(teamId, "Ted")
            val (eventB, eventC) = List(2) { insertEvent(caller) }
            bulk(MockMvcRequestBuilders.post(BATCH_PATH), caller, caller, listOf(eventB, eventC))
            answer(teammate, caller, eventC, "MAYBE")

            repeat(2) { bulk(MockMvcRequestBuilders.delete(BATCH_PATH), caller, caller, listOf(eventB, eventC)) }

            history(caller, caller, eventB).map { it.summary() } shouldBe listOf(
                "NOT_RESPONDED MEMBER Ursula false",
                "ATTENDING MEMBER Ursula false",
            )
            history(caller, caller, eventC).map { it.summary() } shouldBe listOf(
                "MAYBE MEMBER Ted false",
                "ATTENDING MEMBER Ursula false",
            )
        }

        test("a setter is a Member, a former Member or a Platform Admin") {
            val teamId = provisionTeam()
            val viewer = joinTeam(teamId, "Vera")
            val leaver = joinTeam(teamId, "Leo")
            val event = insertEvent(viewer)
            insertChange(event, viewer, "ATTENDING", mid(viewer), minute = 0)
            insertChange(event, viewer, "MAYBE", mid(leaver), minute = 1)
            insertChange(event, viewer, "ABSENT", UUID.randomUUID().toString(), minute = 2)
            deactivate(leaver)

            val setters = history(viewer, viewer, event).map { it["setter"] }

            setters.map { it["kind"].asText() } shouldBe listOf("PLATFORM_ADMIN", "FORMER_MEMBER", "MEMBER")
            setters.map { it.text("memberId") } shouldBe listOf(null, null, mid(viewer))
            setters.map { it.text("displayName") } shouldBe listOf(null, null, "Vera")
        }

        test("the history is newest first, empty without an answer, and 404 for an unknown event or a leaver") {
            val teamId = provisionTeam()
            val jan = joinTeam(teamId, "Jan")
            val silent = joinTeam(teamId, "Sil")
            val leaver = joinTeam(teamId, "Leo")
            val event = insertEvent(jan)
            answer(jan, jan, event, "ATTENDING")
            answer(jan, jan, event, "MAYBE")
            answer(jan, jan, event, "ABSENT")

            history(silent, jan, event).map { it["state"].asText() } shouldBe listOf("ABSENT", "MAYBE", "ATTENDING")
            history(jan, silent, event) shouldBe emptyList()

            getHistory(jan, mid(jan), UUID.randomUUID()).status shouldBe 404
            deactivate(leaver)
            getHistory(jan, mid(leaver), event).status shouldBe 404
            val outsider = joinTeam(provisionTeam(), "Otto")
            getHistory(outsider, mid(jan), event).status shouldBe 404
        }
    }

    private fun JsonNode.text(field: String): String? = get(field)?.takeUnless { it.isNull }?.asText()

    private fun JsonNode.summary() =
        "${this["state"].asText()} ${this["setter"]["kind"].asText()} " +
            "${this["setter"].text("displayName")} ${this["confirmation"].asBoolean()}"

    private fun history(caller: String, target: String, event: UUID): List<JsonNode> {
        val response = getHistory(caller, mid(target), event)
        response.status shouldBe 200
        return mapper.readTree(response.contentAsString)["changes"].toList()
    }

    private fun getHistory(caller: String, memberId: String, event: UUID) =
        perform(MockMvcRequestBuilders.get("/api/events/$event/attendances/$memberId/history"), caller)

    private fun answer(caller: String, target: String, event: UUID, state: String): JsonNode {
        val response = perform(
            MockMvcRequestBuilders.put("/api/events/$event/attendances/${mid(target)}")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""{"state":"$state"}"""),
            caller,
        )
        response.status shouldBe 200
        return mapper.readTree(response.contentAsString)
    }

    private fun bulk(builder: MockHttpServletRequestBuilder, caller: String, target: String, events: List<UUID>) {
        val ids = events.joinToString(prefix = "[", postfix = "]") { "\"$it\"" }
        // Undo's request has no state field; Jackson ignores the extra one.
        perform(
            builder.contentType(MediaType.APPLICATION_JSON)
                .content("""{"userId":"${mid(target)}","eventIds":$ids,"state":"ATTENDING"}"""),
            caller,
        ).status shouldBe 200
    }

    private fun perform(builder: MockHttpServletRequestBuilder, caller: String) =
        mockMvc.perform(builder.with(loginAs(caller, tenant = "public")))
            .andExpect(MockMvcResultMatchers.request().asyncStarted())
            .andReturn()
            .let { mockMvc.perform(MockMvcRequestBuilders.asyncDispatch(it)).andReturn().response }

    private fun provisionTeam(): UUID {
        tenantSchemaAdapter.provisionPlatformSchema()
        tenantSchemaAdapter.provisionTenantSchema("public")
        val teamId = UUID.randomUUID()
        jdbcTemplate.execute(
            "INSERT INTO public.teams (id, name, slug, schema_name) " +
                "VALUES ('$teamId'::uuid, 'Team $teamId', 'history-$teamId', 'history-$teamId')",
        )
        return teamId
    }

    private fun joinTeam(teamId: UUID, name: String): String {
        val userId = UUID.randomUUID().toString()
        jdbcTemplate.execute(
            "INSERT INTO public.users (id, email, display_name) " +
                "VALUES ('$userId'::uuid, 'history-$userId@test.com', '$name')",
        )
        jdbcTemplate.execute("SELECT public.tb_add_member('$teamId'::uuid, '$userId'::uuid, 'USER', 'Setter')")
        return userId
    }

    private fun deactivate(userId: String) {
        jdbcTemplate.update("UPDATE public.team_members SET active = false WHERE user_id = ?::uuid", userId)
    }

    private fun insertEvent(createdBy: String): UUID {
        val eventId = UUID.randomUUID()
        jdbcTemplate.execute(
            """
            INSERT INTO public.events (uuid, event_type_id, title, start_time, end_time, created_by_member_id, created_at, updated_at)
            VALUES ('$eventId'::uuid,
                (SELECT id FROM public.event_types WHERE name = 'Training'),
                'History Test', '2050-07-01 20:00:00+00', '2050-07-01 22:00:00+00',
                '${mid(createdBy)}'::uuid, now(), now())
            """,
        )
        return eventId
    }

    private fun insertChange(event: UUID, target: String, state: String, changedBy: String, minute: Int) {
        jdbcTemplate.update(
            "INSERT INTO public.attendance_changes (event_id, member_id, state, changed_by_member_id, changed_at) " +
                "SELECT id, ?::uuid, ?, ?::uuid, TIMESTAMPTZ '2026-09-01 12:00:00+00' + make_interval(mins => ?) " +
                "FROM public.events WHERE uuid = ?::uuid",
            mid(target), state, changedBy, minute, event,
        )
    }

    // The Member id of an Account (ADR-0051). Read before a test deactivates the Member.
    private fun mid(userId: String) = jdbcTemplate.memberIdOf(userId)

    private companion object {
        const val BATCH_PATH = "/api/attendances/batch"
    }
}
