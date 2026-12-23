package com.github.zzave.teambalance.api.interfaces

import com.fasterxml.jackson.databind.ObjectMapper
import com.github.zzave.teambalance.api.TeamBalanceIT
import io.kotest.matchers.shouldBe
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.core.io.ClassPathResource
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator
import org.springframework.http.MediaType
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.test.context.ActiveProfiles
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.MvcResult
import org.springframework.test.web.servlet.ResultActions
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders
import org.springframework.test.web.servlet.result.MockMvcResultMatchers
import java.util.UUID
import javax.sql.DataSource

// Merged with the inherited "test" profile from TeamBalanceIT (inheritProfiles).
@ActiveProfiles("e2e")
@AutoConfigureMockMvc
class E2eSupportIT : TeamBalanceIT() {

    @Autowired
    lateinit var mockMvc: MockMvc

    @Autowired
    lateinit var jdbcTemplate: JdbcTemplate

    @Autowired
    lateinit var dataSource: DataSource

    init {
        test("e2e profile provisions the team_test schema and seeds team, user and membership") {
            val schemaCount = jdbcTemplate.queryForObject(
                "SELECT count(*) FROM information_schema.schemata WHERE schema_name = 'team_test'",
                Int::class.java,
            )
            schemaCount shouldBe 1

            val membershipCount = jdbcTemplate.queryForObject(
                """
                SELECT count(*) FROM public.team_members tm
                JOIN public.teams t ON t.id = tm.team_id
                JOIN public.users u ON u.id = tm.user_id
                WHERE t.schema_name = 'team_test' AND u.email = 'e2e@example.com'
                """,
                Int::class.java,
            )
            membershipCount shouldBe 1
        }

        test("e2e profile seeds a future event and NO attendance row for the e2e user") {
            val eventCount = jdbcTemplate.queryForObject(
                "SELECT count(*) FROM team_test.events WHERE title = 'E2E Training' AND start_time > now()",
                Int::class.java,
            )
            eventCount shouldBe 1

            // The seeded user must start not-responded, and NOT_RESPONDED is the *absence* of a row
            // (ADR-0009, ADR-0020) — it is resolved by outer-joining the roster, never stored. A
            // materialized NOT_RESPONDED row would read as a blank while behaving as an answer, which
            // silently breaks create-only writes: Bulk Attend would count this event as fillable but
            // its guard would find a row and skip it, so the "Attend N" count could never reach zero.
            // This assertion is the guard against that row coming back.
            val attendanceCount = jdbcTemplate.queryForObject(
                """
                SELECT count(*) FROM team_test.attendances a
                JOIN team_test.events e ON e.id = a.event_id
                JOIN public.team_members tm ON tm.id = a.member_id
                JOIN public.users u ON u.id = tm.user_id
                WHERE e.title = 'E2E Training' AND u.email = 'e2e@example.com'
                """,
                Int::class.java,
            )
            attendanceCount shouldBe 0
        }

        // The history of a pair without an answer is what an earlier e2e run left behind.
        test("e2e seed removes history that has no answer and keeps the rest") {
            val answered = UUID.randomUUID()
            val stale = UUID.randomUUID()
            jdbcTemplate.update(
                """
                INSERT INTO team_test.attendances (event_id, member_id, state, changed_by_member_id)
                SELECT e.id, ?, 'ATTENDING', ? FROM team_test.events e WHERE e.title = 'E2E Training'
                """,
                answered, answered,
            )
            listOf(answered, stale).forEach { member ->
                jdbcTemplate.update(
                    """
                    INSERT INTO team_test.attendance_changes (event_id, member_id, state, changed_by_member_id, changed_at)
                    SELECT e.id, ?, 'ATTENDING', ?, now() FROM team_test.events e WHERE e.title = 'E2E Training'
                    """,
                    member, member,
                )
            }

            ResourceDatabasePopulator(ClassPathResource("db/e2e/seed.sql")).execute(dataSource)

            fun changesOf(member: UUID) = jdbcTemplate.queryForObject(
                "SELECT count(*) FROM team_test.attendance_changes WHERE member_id = ?",
                Int::class.java,
                member,
            )
            changesOf(stale) shouldBe 0
            changesOf(answered) shouldBe 1

            // The database is shared between specs.
            jdbcTemplate.update("DELETE FROM team_test.attendances WHERE member_id = ?", answered)
            jdbcTemplate.update("DELETE FROM team_test.attendance_changes WHERE member_id = ?", answered)
        }

        test("plaintext magic-link token is retrievable via the e2e endpoint and verifies") {
            val email = "e2e@example.com"

            val (_, requested) = performAsync(
                MockMvcRequestBuilders.post("/api/auth/magic-link/request")
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""{"email":"$email"}"""),
            )
            requested.andExpect(MockMvcResultMatchers.status().isAccepted)

            val tokenResult = mockMvc.perform(
                MockMvcRequestBuilders.get("/internal/e2e/magic-link-token").param("email", email),
            )
                .andExpect(MockMvcResultMatchers.status().isOk)
                .andExpect(MockMvcResultMatchers.jsonPath("$.token").isString)
                .andReturn()
            val token = ObjectMapper().readTree(tokenResult.response.contentAsString)["token"].asText()

            val (_, verified) = performAsync(
                MockMvcRequestBuilders.post("/api/auth/magic-link/verify")
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""{"token":"$token"}"""),
            )
            verified.andExpect(MockMvcResultMatchers.status().isOk)
                .andExpect(MockMvcResultMatchers.jsonPath("$.user.email").value(email))
                .andExpect(MockMvcResultMatchers.jsonPath("$.inviteOutcome").doesNotExist())
        }

        // Guards the seed ↔ domain-model contract: a fixture row the Event mapper can't
        // internalize (e.g. NULL end_time) 500s here instead of only failing the slow e2e.
        test("seeded tenant data is servable through the events API as the e2e user") {
            val email = "e2e@example.com"

            val (_, requested) = performAsync(
                MockMvcRequestBuilders.post("/api/auth/magic-link/request")
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""{"email":"$email"}"""),
            )
            requested.andExpect(MockMvcResultMatchers.status().isAccepted)

            val tokenResult = mockMvc.perform(
                MockMvcRequestBuilders.get("/internal/e2e/magic-link-token").param("email", email),
            ).andReturn()
            val token = ObjectMapper().readTree(tokenResult.response.contentAsString)["token"].asText()

            val (_, verified) = performAsync(
                MockMvcRequestBuilders.post("/api/auth/magic-link/verify")
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""{"token":"$token"}"""),
            )
            verified.andExpect(MockMvcResultMatchers.status().isOk)
            val session = verified.andReturn().response.getCookie("SESSION")!!

            // Query params must be in the URI: the Wirespec adapter parses the raw query string,
            // which MockMvc's .param() does not populate.
            val (_, events) = performAsync(
                MockMvcRequestBuilders.get("/api/events?include-past=false").cookie(session),
            )
            events.andExpect(MockMvcResultMatchers.status().isOk)
                .andExpect(MockMvcResultMatchers.jsonPath("$.events[?(@.title == 'E2E Training')]").exists())
        }

        test("a token requested under one casing of an address is found under another") {
            val local = "case-${UUID.randomUUID()}"
            val (_, requested) = performAsync(
                MockMvcRequestBuilders.post("/api/auth/magic-link/request")
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""{"email":"${local.uppercase()}@Example.com"}"""),
            )
            requested.andExpect(MockMvcResultMatchers.status().isAccepted)

            mockMvc.perform(
                MockMvcRequestBuilders.get("/internal/e2e/magic-link-token").param("email", "$local@EXAMPLE.com"),
            ).andExpect(MockMvcResultMatchers.status().isOk)
        }

        test("e2e token endpoint returns 404 for an email without a requested token") {
            mockMvc.perform(
                MockMvcRequestBuilders.get("/internal/e2e/magic-link-token").param("email", "nobody@example.com"),
            ).andExpect(MockMvcResultMatchers.status().isNotFound)
        }
    }

    private fun performAsync(builder: MockHttpServletRequestBuilder): Pair<MvcResult, ResultActions> {
        val started = mockMvc.perform(builder)
            .andExpect(MockMvcResultMatchers.request().asyncStarted())
            .andReturn()
        return started to mockMvc.perform(MockMvcRequestBuilders.asyncDispatch(started))
    }
}
