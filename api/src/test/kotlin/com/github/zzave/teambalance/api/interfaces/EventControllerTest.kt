package com.github.zzave.teambalance.api.interfaces

import com.fasterxml.jackson.databind.ObjectMapper
import com.github.zzave.teambalance.api.TeamBalanceIT
import com.github.zzave.teambalance.api.domain.port.AttendanceRepository
import com.github.zzave.teambalance.api.infrastructure.multitenancy.TenantSchemaAdapter
import io.kotest.matchers.shouldBe
import org.mockito.ArgumentMatchers
import org.mockito.Mockito
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.http.MediaType
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders
import org.springframework.test.web.servlet.result.MockMvcResultMatchers
import java.util.UUID
import com.github.zzave.teambalance.api.infrastructure.identity.loginAs

private const val JAN_USER_ID = "b0000000-0000-0000-0000-000000000001"
private const val LISA_USER_ID = "b0000000-0000-0000-0000-000000000002"
private const val TOM_USER_ID = "b0000000-0000-0000-0000-000000000003"
private const val TEAM_ID = "a0000000-0000-0000-0000-000000000001"

// A Kotest FunSpec accumulates every `test { }` into the one class body, so this integration suite
// trips the LargeClass heuristic as event scenarios grow. Splitting it is a separate concern.
@Suppress("LargeClass")
@AutoConfigureMockMvc
class EventControllerTest : TeamBalanceIT() {

    @Autowired
    lateinit var mockMvc: MockMvc

    @Autowired
    lateinit var jdbcTemplate: JdbcTemplate

    @Autowired
    lateinit var tenantSchemaAdapter: TenantSchemaAdapter

    // Spy the real adapter (it still delegates to Postgres) so we can count DB round trips and prove
    // the listing resolves all events' attendance in one batched query instead of one query per event.
    @MockitoSpyBean
    lateinit var attendanceRepository: AttendanceRepository

    init {
        test("GET /api/events without the required include-past query parameter returns 400") {
            mockMvc.perform(
                MockMvcRequestBuilders.get("/api/events")
                    .with(loginAs(JAN_USER_ID, tenant = "public")),
            )
                .andExpect(MockMvcResultMatchers.status().isBadRequest)
                .andExpect(MockMvcResultMatchers.jsonPath("$.error").value("Param include-past cannot be null"))
        }

        test("GET /api/events/{id} returns role for each attendee") {
            tenantSchemaAdapter.provisionPlatformSchema()
            tenantSchemaAdapter.provisionTenantSchema("public")

            jdbcTemplate.execute(
                """
                INSERT INTO public.teams (id, name, slug, schema_name)
                VALUES ('$TEAM_ID'::uuid, 'Test Team', 'test-team', 'public')
                ON CONFLICT DO NOTHING
            """
            )
            jdbcTemplate.execute(
                """
                INSERT INTO public.users (id, email, display_name)
                VALUES ('$JAN_USER_ID'::uuid, 'jan@test.com', 'Jan de Vries')
                ON CONFLICT DO NOTHING
            """
            )
            jdbcTemplate.execute(
                "SELECT public.tb_add_member('$TEAM_ID'::uuid, '$JAN_USER_ID'::uuid, 'ADMIN', 'Setter')"
            )

            val eventId = UUID.randomUUID()

            jdbcTemplate.execute(
                """
                INSERT INTO public.events (uuid, event_type_id, title, start_time, end_time, created_by_member_id, created_at, updated_at)
                VALUES ('$eventId'::uuid,
                    (SELECT id FROM public.event_types WHERE name = 'Training'),
                    'Test Match', '2026-07-01 20:00:00+00', '2026-07-01 22:00:00+00',
                    '$JAN_USER_ID'::uuid, now(), now())
            """
            )

            insertAttendance(eventId, JAN_USER_ID)

            val mvcResult = mockMvc.perform(
                MockMvcRequestBuilders.get("/api/events/$eventId")
                    .with(loginAs(JAN_USER_ID, tenant = "public")),
            )
                .andExpect(MockMvcResultMatchers.request().asyncStarted())
                .andReturn()

            mockMvc.perform(MockMvcRequestBuilders.asyncDispatch(mvcResult))
                .andExpect(MockMvcResultMatchers.status().isOk)
                .andExpect(MockMvcResultMatchers.jsonPath("$.attendances[?(@.userId=='${mid(JAN_USER_ID)}')].role").value("Setter"))
                .andExpect(
                    MockMvcResultMatchers.jsonPath("$.attendances[?(@.userId=='${mid(JAN_USER_ID)}')].displayName")
                        .value("Jan de Vries"),
                )
        }

        test("GET /api/events returns roleBreakdown per event in the list") {
            tenantSchemaAdapter.provisionPlatformSchema()
            tenantSchemaAdapter.provisionTenantSchema("public")

            jdbcTemplate.execute(
                """
                INSERT INTO public.teams (id, name, slug, schema_name)
                VALUES ('$TEAM_ID'::uuid, 'Test Team', 'test-team', 'public')
                ON CONFLICT DO NOTHING
            """
            )
            jdbcTemplate.execute(
                """
                INSERT INTO public.users (id, email, display_name)
                VALUES ('$JAN_USER_ID'::uuid, 'jan@test.com', 'Jan de Vries')
                ON CONFLICT DO NOTHING
            """
            )
            jdbcTemplate.execute(
                "SELECT public.tb_add_member('$TEAM_ID'::uuid, '$JAN_USER_ID'::uuid, 'USER', 'Setter')"
            )

            val eventId = UUID.randomUUID()
            jdbcTemplate.execute(
                """
                INSERT INTO public.events (uuid, event_type_id, title, start_time, end_time, created_by_member_id, created_at, updated_at)
                VALUES ('$eventId'::uuid,
                    (SELECT id FROM public.event_types WHERE name = 'Training'),
                    'List Breakdown Test', '2050-07-01 20:00:00+00', '2050-07-01 22:00:00+00',
                    '$JAN_USER_ID'::uuid, now(), now())
            """
            )
            insertAttendance(eventId, JAN_USER_ID)

            val mvcResult = mockMvc.perform(
                MockMvcRequestBuilders.get("/api/events?include-past=true")
                    .with(loginAs(JAN_USER_ID, tenant = "public")),
            )
                .andExpect(MockMvcResultMatchers.request().asyncStarted())
                .andReturn()

            mockMvc.perform(MockMvcRequestBuilders.asyncDispatch(mvcResult))
                .andExpect(MockMvcResultMatchers.status().isOk)
                .andExpect(
                    MockMvcResultMatchers.jsonPath("$.events[?(@.id=='$eventId')].attendanceSummary.roleBreakdown[0].role")
                        .value("Setter")
                )
                .andExpect(
                    MockMvcResultMatchers.jsonPath("$.events[?(@.id=='$eventId')].attendanceSummary.roleBreakdown[0].attending")
                        .value(1)
                )
        }

        test("GET /api/events carries a row's setter when a teammate answered for its member") {
            tenantSchemaAdapter.provisionPlatformSchema()
            tenantSchemaAdapter.provisionTenantSchema("public")

            jdbcTemplate.execute(
                """
                INSERT INTO public.teams (id, name, slug, schema_name)
                VALUES ('$TEAM_ID'::uuid, 'Test Team', 'test-team', 'public')
                ON CONFLICT DO NOTHING
            """
            )
            jdbcTemplate.execute(
                """
                INSERT INTO public.users (id, email, display_name)
                VALUES ('$JAN_USER_ID'::uuid, 'jan@test.com', 'Jan de Vries'),
                       ('$LISA_USER_ID'::uuid, 'lisa@test.com', 'Lisa Bakker')
                ON CONFLICT DO NOTHING
            """
            )
            jdbcTemplate.execute(
                "SELECT public.tb_add_member('$TEAM_ID'::uuid, '$JAN_USER_ID'::uuid, 'USER', 'Setter')"
            )
            jdbcTemplate.execute(
                "SELECT public.tb_add_member('$TEAM_ID'::uuid, '$LISA_USER_ID'::uuid, 'USER', 'Libero')"
            )

            val eventId = UUID.randomUUID()
            jdbcTemplate.execute(
                """
                INSERT INTO public.events (uuid, event_type_id, title, start_time, end_time, created_by_member_id, created_at, updated_at)
                VALUES ('$eventId'::uuid,
                    (SELECT id FROM public.event_types WHERE name = 'Training'),
                    'Attribution Test', '2050-07-01 20:00:00+00', '2050-07-01 22:00:00+00',
                    '$JAN_USER_ID'::uuid, now(), now())
            """
            )
            insertAttendance(eventId, JAN_USER_ID, changedBy = LISA_USER_ID)
            insertAttendance(eventId, LISA_USER_ID)

            val list = mockMvc.perform(
                MockMvcRequestBuilders.get("/api/events?include-past=true")
                    .with(loginAs(JAN_USER_ID, tenant = "public")),
            ).andExpect(MockMvcResultMatchers.request().asyncStarted()).andReturn()

            mockMvc.perform(MockMvcRequestBuilders.asyncDispatch(list))
                .andExpect(MockMvcResultMatchers.status().isOk)
                .andExpect(
                    MockMvcResultMatchers
                        .jsonPath("$.events[?(@.id=='$eventId')].attendances[?(@.userId=='${mid(JAN_USER_ID)}')].changedBy")
                        .value(mid(LISA_USER_ID))
                )
                // Raw, not filtered: a self-set row reports its own member, and the "only when it
                // wasn't you" rule stays with the client that renders it.
                .andExpect(
                    MockMvcResultMatchers
                        .jsonPath("$.events[?(@.id=='$eventId')].attendances[?(@.userId=='${mid(LISA_USER_ID)}')].changedBy")
                        .value(mid(LISA_USER_ID))
                )
        }

        test("GET /api/events/{id} attendanceSummary.roleBreakdown contains only ATTENDING members") {
            tenantSchemaAdapter.provisionPlatformSchema()
            tenantSchemaAdapter.provisionTenantSchema("public")

            jdbcTemplate.execute(
                """
                INSERT INTO public.teams (id, name, slug, schema_name)
                VALUES ('$TEAM_ID'::uuid, 'Test Team', 'test-team', 'public')
                ON CONFLICT DO NOTHING
            """
            )
            jdbcTemplate.execute(
                """
                INSERT INTO public.users (id, email, display_name)
                VALUES ('$JAN_USER_ID'::uuid, 'jan@test.com', 'Jan de Vries')
                ON CONFLICT DO NOTHING
            """
            )
            jdbcTemplate.execute(
                "SELECT public.tb_add_member('$TEAM_ID'::uuid, '$JAN_USER_ID'::uuid, 'USER', 'Setter')"
            )
            jdbcTemplate.execute(
                """
                INSERT INTO public.users (id, email, display_name)
                VALUES ('$LISA_USER_ID'::uuid, 'lisa@test.com', 'Lisa Bakker')
                ON CONFLICT DO NOTHING
            """
            )
            jdbcTemplate.execute(
                "SELECT public.tb_add_member('$TEAM_ID'::uuid, '$LISA_USER_ID'::uuid, 'USER', 'Libero')"
            )
            jdbcTemplate.execute(
                """
                INSERT INTO public.users (id, email, display_name)
                VALUES ('$TOM_USER_ID'::uuid, 'tom@test.com', 'Tom Visser')
                ON CONFLICT DO NOTHING
            """
            )
            jdbcTemplate.execute(
                "SELECT public.tb_add_member('$TEAM_ID'::uuid, '$TOM_USER_ID'::uuid, 'USER', 'Middle')"
            )

            val eventId = java.util.UUID.randomUUID()
            jdbcTemplate.execute(
                """
                INSERT INTO public.events (uuid, event_type_id, title, start_time, end_time, created_by_member_id, created_at, updated_at)
                VALUES ('$eventId'::uuid,
                    (SELECT id FROM public.event_types WHERE name = 'Training'),
                    'Role Breakdown Test', '2026-07-01 20:00:00+00', '2026-07-01 22:00:00+00',
                    '$JAN_USER_ID'::uuid, now(), now())
            """
            )

            insertAttendance(eventId, JAN_USER_ID)
            insertAttendance(eventId, LISA_USER_ID)
            insertAttendance(eventId, TOM_USER_ID, "MAYBE")

            val mvcResult = mockMvc.perform(
                MockMvcRequestBuilders.get("/api/events/$eventId")
                    .with(loginAs(JAN_USER_ID, tenant = "public")),
            )
                .andExpect(MockMvcResultMatchers.request().asyncStarted())
                .andReturn()

            mockMvc.perform(MockMvcRequestBuilders.asyncDispatch(mvcResult))
                .andExpect(MockMvcResultMatchers.status().isOk)
                .andExpect(MockMvcResultMatchers.jsonPath("$.attendanceSummary.roleBreakdown.length()").value(2))
                .andExpect(MockMvcResultMatchers.jsonPath("$.attendanceSummary.roleBreakdown[0].role").value("Libero"))
                .andExpect(MockMvcResultMatchers.jsonPath("$.attendanceSummary.roleBreakdown[0].attending").value(1))
                .andExpect(MockMvcResultMatchers.jsonPath("$.attendanceSummary.roleBreakdown[1].role").value("Setter"))
                .andExpect(MockMvcResultMatchers.jsonPath("$.attendanceSummary.roleBreakdown[1].attending").value(1))
        }

        test("GET /api/events/{id} attendanceSummary.roleBreakdown sums members sharing a role and orders by count desc") {
            tenantSchemaAdapter.provisionPlatformSchema()
            tenantSchemaAdapter.provisionTenantSchema("public")

            // Member ids unique to this test: integration tests share DB state and seed with
            // ON CONFLICT DO NOTHING, so reusing the shared ids would keep roles set by other tests.
            // Since #143 the uniqueness must hold ACROSS specs too, not just within this one: tenant
            // routing resolves a sole membership and answers *nothing* for a user who turns out to
            // belong to two Teams, so a user id shared with another spec's Team no longer resolves at
            // all.
            val setterAId = "b0000000-0000-0000-0000-0000000000d1"
            val setterBId = "b0000000-0000-0000-0000-0000000000d2"
            val liberoId = "b0000000-0000-0000-0000-0000000000d3"

            jdbcTemplate.execute(
                """
                INSERT INTO public.teams (id, name, slug, schema_name)
                VALUES ('$TEAM_ID'::uuid, 'Test Team', 'test-team', 'public')
                ON CONFLICT DO NOTHING
            """
            )
            listOf(
                Triple(setterAId, "setter-a@test.com", "Setter"),
                Triple(setterBId, "setter-b@test.com", "Setter"),
                Triple(liberoId, "libero@test.com", "Libero"),
            ).forEach { (userId, email, role) ->
                jdbcTemplate.execute(
                    """
                    INSERT INTO public.users (id, email, display_name)
                    VALUES ('$userId'::uuid, '$email', '$email')
                    ON CONFLICT DO NOTHING
                """
                )
                jdbcTemplate.execute(
                    "SELECT public.tb_add_member('$TEAM_ID'::uuid, '$userId'::uuid, 'USER', '$role')"
                )
            }

            val eventId = UUID.randomUUID()
            jdbcTemplate.execute(
                """
                INSERT INTO public.events (uuid, event_type_id, title, start_time, end_time, created_by_member_id, created_at, updated_at)
                VALUES ('$eventId'::uuid,
                    (SELECT id FROM public.event_types WHERE name = 'Training'),
                    'Shared Role Test', '2026-07-01 20:00:00+00', '2026-07-01 22:00:00+00',
                    '$setterAId'::uuid, now(), now())
            """
            )
            listOf(setterAId, setterBId, liberoId).forEach { userId ->
                insertAttendance(eventId, userId)
            }

            val mvcResult = mockMvc.perform(
                MockMvcRequestBuilders.get("/api/events/$eventId")
                    .with(loginAs(setterAId, tenant = "public")),
            )
                .andExpect(MockMvcResultMatchers.request().asyncStarted())
                .andReturn()

            mockMvc.perform(MockMvcRequestBuilders.asyncDispatch(mvcResult))
                .andExpect(MockMvcResultMatchers.status().isOk)
                .andExpect(MockMvcResultMatchers.jsonPath("$.attendanceSummary.roleBreakdown.length()").value(2))
                .andExpect(MockMvcResultMatchers.jsonPath("$.attendanceSummary.roleBreakdown[0].role").value("Setter"))
                .andExpect(MockMvcResultMatchers.jsonPath("$.attendanceSummary.roleBreakdown[0].attending").value(2))
                .andExpect(MockMvcResultMatchers.jsonPath("$.attendanceSummary.roleBreakdown[1].role").value("Libero"))
                .andExpect(MockMvcResultMatchers.jsonPath("$.attendanceSummary.roleBreakdown[1].attending").value(1))
        }

        test("GET /api/events/{id} with no responses counts every current member as not-responded") {
            tenantSchemaAdapter.provisionPlatformSchema()
            tenantSchemaAdapter.provisionTenantSchema("public")

            jdbcTemplate.execute(
                """
                INSERT INTO public.teams (id, name, slug, schema_name)
                VALUES ('$TEAM_ID'::uuid, 'Test Team', 'test-team', 'public')
                ON CONFLICT DO NOTHING
            """
            )
            jdbcTemplate.execute(
                """
                INSERT INTO public.users (id, email, display_name)
                VALUES ('$JAN_USER_ID'::uuid, 'jan@test.com', 'Jan de Vries')
                ON CONFLICT DO NOTHING
            """
            )
            jdbcTemplate.execute(
                "SELECT public.tb_add_member('$TEAM_ID'::uuid, '$JAN_USER_ID'::uuid, 'USER', 'Setter')"
            )

            val eventId = UUID.randomUUID()
            jdbcTemplate.execute(
                """
                INSERT INTO public.events (uuid, event_type_id, title, start_time, end_time, created_by_member_id, created_at, updated_at)
                VALUES ('$eventId'::uuid,
                    (SELECT id FROM public.event_types WHERE name = 'Training'),
                    'No Responses Test', '2026-07-01 20:00:00+00', '2026-07-01 22:00:00+00',
                    '$JAN_USER_ID'::uuid, now(), now())
            """
            )

            val memberCount = jdbcTemplate.queryForObject(
                "SELECT count(*) FROM public.team_members WHERE team_id = '$TEAM_ID'::uuid AND active = true",
                Long::class.java,
            )!!.toInt()

            val mvcResult = mockMvc.perform(
                MockMvcRequestBuilders.get("/api/events/$eventId")
                    .with(loginAs(JAN_USER_ID, tenant = "public")),
            )
                .andExpect(MockMvcResultMatchers.request().asyncStarted())
                .andReturn()

            mockMvc.perform(MockMvcRequestBuilders.asyncDispatch(mvcResult))
                .andExpect(MockMvcResultMatchers.status().isOk)
                .andExpect(MockMvcResultMatchers.jsonPath("$.attendanceSummary.roleBreakdown.length()").value(0))
                .andExpect(MockMvcResultMatchers.jsonPath("$.attendanceSummary.attending").value(0))
                .andExpect(MockMvcResultMatchers.jsonPath("$.attendanceSummary.maybe").value(0))
                .andExpect(MockMvcResultMatchers.jsonPath("$.attendanceSummary.absent").value(0))
                .andExpect(MockMvcResultMatchers.jsonPath("$.attendanceSummary.notResponded").value(memberCount))
        }

        test("POST /api/events creates no attendance rows yet reports every member as not-responded") {
            tenantSchemaAdapter.provisionPlatformSchema()
            tenantSchemaAdapter.provisionTenantSchema("public")

            // teams.schema_name is UNIQUE, so this suite's tests all share the single 'public'-schema
            // team ($TEAM_ID) — inserts are idempotent (ON CONFLICT DO NOTHING) across tests.
            jdbcTemplate.execute(
                """
                INSERT INTO public.teams (id, name, slug, schema_name)
                VALUES ('$TEAM_ID'::uuid, 'Test Team', 'test-team', 'public')
                ON CONFLICT DO NOTHING
            """
            )
            jdbcTemplate.execute(
                """
                INSERT INTO public.users (id, email, display_name)
                VALUES ('$JAN_USER_ID'::uuid, 'jan@test.com', 'Jan de Vries')
                ON CONFLICT DO NOTHING
            """
            )
            jdbcTemplate.execute(
                "SELECT public.tb_add_member('$TEAM_ID'::uuid, '$JAN_USER_ID'::uuid, 'ADMIN', 'Setter')"
            )
            jdbcTemplate.execute(
                """
                INSERT INTO public.users (id, email, display_name)
                VALUES ('$LISA_USER_ID'::uuid, 'lisa@test.com', 'Lisa Bakker')
                ON CONFLICT DO NOTHING
            """
            )
            jdbcTemplate.execute(
                "SELECT public.tb_add_member('$TEAM_ID'::uuid, '$LISA_USER_ID'::uuid, 'USER', 'Libero')"
            )
            val memberCount = jdbcTemplate.queryForObject(
                "SELECT count(*) FROM public.team_members WHERE team_id = '$TEAM_ID'::uuid AND active = true",
                Long::class.java,
            )!!.toInt()

            val eventTypeId = jdbcTemplate.queryForObject(
                "SELECT uuid FROM public.event_types WHERE name = 'Training'",
                UUID::class.java,
            )

            val mvcResult = mockMvc.perform(
                MockMvcRequestBuilders.post("/api/events")
                    .with(loginAs(JAN_USER_ID, tenant = "public"))
                    
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(
                        """
                        {
                          "eventTypeId": "$eventTypeId",
                          "title": "Created via API",
                          "description": null,
                          "startTime": "2026-08-01T20:00:00Z",
                          "endTime": "2026-08-01T22:00:00Z",
                          "location": null
                        }
                        """.trimIndent()
                    ),
            )
                .andExpect(MockMvcResultMatchers.request().asyncStarted())
                .andReturn()

            mockMvc.perform(MockMvcRequestBuilders.asyncDispatch(mvcResult))
                .andExpect(MockMvcResultMatchers.status().isCreated)
                .andExpect(MockMvcResultMatchers.jsonPath("$.attendanceSummary.notResponded").value(memberCount))

            val attendanceRows = jdbcTemplate.queryForObject(
                "SELECT count(*) FROM public.attendances WHERE event_id IN (SELECT id FROM public.events WHERE title = 'Created via API')",
                Long::class.java,
            )
            attendanceRows shouldBe 0L
        }

        test("POST then GET /api/events round-trips a non-null description and location verbatim") {
            tenantSchemaAdapter.provisionPlatformSchema()
            tenantSchemaAdapter.provisionTenantSchema("public")

            jdbcTemplate.execute(
                """
                INSERT INTO public.teams (id, name, slug, schema_name)
                VALUES ('$TEAM_ID'::uuid, 'Test Team', 'test-team', 'public')
                ON CONFLICT DO NOTHING
            """
            )
            jdbcTemplate.execute(
                """
                INSERT INTO public.users (id, email, display_name)
                VALUES ('$JAN_USER_ID'::uuid, 'jan@test.com', 'Jan de Vries')
                ON CONFLICT DO NOTHING
            """
            )
            jdbcTemplate.execute(
                "SELECT public.tb_add_member('$TEAM_ID'::uuid, '$JAN_USER_ID'::uuid, 'ADMIN', 'Setter')"
            )

            val eventTypeId = jdbcTemplate.queryForObject(
                "SELECT uuid FROM public.event_types WHERE name = 'Training'",
                UUID::class.java,
            )

            val mvcResult = mockMvc.perform(
                MockMvcRequestBuilders.post("/api/events")
                    .with(loginAs(JAN_USER_ID, tenant = "public"))
                    
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(
                        """
                        {
                          "eventTypeId": "$eventTypeId",
                          "title": "Described event",
                          "description": "Bring your own ball",
                          "startTime": "2026-08-01T20:00:00Z",
                          "endTime": "2026-08-01T22:00:00Z",
                          "location": "Sporthal de Pijp"
                        }
                        """.trimIndent()
                    ),
            )
                .andExpect(MockMvcResultMatchers.request().asyncStarted())
                .andReturn()

            mockMvc.perform(MockMvcRequestBuilders.asyncDispatch(mvcResult))
                .andExpect(MockMvcResultMatchers.status().isCreated)
                .andExpect(MockMvcResultMatchers.jsonPath("$.description").value("Bring your own ball"))
                .andExpect(MockMvcResultMatchers.jsonPath("$.location").value("Sporthal de Pijp"))

            val stored = jdbcTemplate.queryForObject(
                "SELECT description FROM public.events WHERE title = 'Described event'",
                String::class.java,
            )
            stored shouldBe "Bring your own ball"

            val storedLocation = jdbcTemplate.queryForObject(
                "SELECT location FROM public.events WHERE title = 'Described event'",
                String::class.java,
            )
            storedLocation shouldBe "Sporthal de Pijp"

            val eventId = jdbcTemplate.queryForObject(
                "SELECT uuid FROM public.events WHERE title = 'Described event'",
                UUID::class.java,
            )
            val getResult = mockMvc.perform(
                MockMvcRequestBuilders.get("/api/events/$eventId")
                    .with(loginAs(JAN_USER_ID, tenant = "public")),
            )
                .andExpect(MockMvcResultMatchers.request().asyncStarted())
                .andReturn()

            mockMvc.perform(MockMvcRequestBuilders.asyncDispatch(getResult))
                .andExpect(MockMvcResultMatchers.status().isOk)
                .andExpect(MockMvcResultMatchers.jsonPath("$.description").value("Bring your own ball"))
                .andExpect(MockMvcResultMatchers.jsonPath("$.location").value("Sporthal de Pijp"))
                .andExpect(MockMvcResultMatchers.jsonPath("$.eventType.name").value("Training"))
                .andExpect(MockMvcResultMatchers.jsonPath("$.eventType.color").value("#249E6C"))
        }

        test("POST /api/events by a user with no team membership is rejected, not silently defaulted") {
            tenantSchemaAdapter.provisionPlatformSchema()
            tenantSchemaAdapter.provisionTenantSchema("public")

            val teamlessUserId = "b0000000-0000-0000-0000-0000000000ff"
            jdbcTemplate.execute(
                """
                INSERT INTO public.users (id, email, display_name)
                VALUES ('$teamlessUserId'::uuid, 'teamless@test.com', 'Teamless User')
                ON CONFLICT DO NOTHING
            """
            )

            val mvcResult = mockMvc.perform(
                MockMvcRequestBuilders.post("/api/events")
                    .with(loginAs(teamlessUserId, tenant = "public"))
                    
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(
                        """
                        {
                          "eventTypeId": "00000000-0000-0000-0000-000000000000",
                          "title": "Should not be created",
                          "description": null,
                          "startTime": "2026-08-01T20:00:00Z",
                          "endTime": "2026-08-01T22:00:00Z",
                          "location": null
                        }
                        """.trimIndent()
                    ),
            )
                .andExpect(MockMvcResultMatchers.request().asyncStarted())
                .andReturn()

            mockMvc.perform(MockMvcRequestBuilders.asyncDispatch(mvcResult))
                .andExpect(MockMvcResultMatchers.status().isForbidden)
        }

        test("POST /api/events by a non-admin team member is rejected with 403") {
            tenantSchemaAdapter.provisionPlatformSchema()
            tenantSchemaAdapter.provisionTenantSchema("public")

            jdbcTemplate.execute(
                """
                INSERT INTO public.teams (id, name, slug, schema_name)
                VALUES ('$TEAM_ID'::uuid, 'Test Team', 'test-team', 'public')
                ON CONFLICT DO NOTHING
            """
            )
            jdbcTemplate.execute(
                """
                INSERT INTO public.users (id, email, display_name)
                VALUES ('$LISA_USER_ID'::uuid, 'lisa@test.com', 'Lisa Bakker')
                ON CONFLICT DO NOTHING
            """
            )
            jdbcTemplate.execute(
                "SELECT public.tb_add_member('$TEAM_ID'::uuid, '$LISA_USER_ID'::uuid, 'USER', 'Libero')"
            )

            val eventTypeId = jdbcTemplate.queryForObject(
                "SELECT uuid FROM public.event_types WHERE name = 'Training'",
                UUID::class.java,
            )

            val mvcResult = mockMvc.perform(
                MockMvcRequestBuilders.post("/api/events")
                    .with(loginAs(LISA_USER_ID, tenant = "public"))
                    
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(
                        """
                        {
                          "eventTypeId": "$eventTypeId",
                          "title": "Should not be created",
                          "description": null,
                          "startTime": "2026-08-01T20:00:00Z",
                          "endTime": "2026-08-01T22:00:00Z",
                          "location": null
                        }
                        """.trimIndent()
                    ),
            )
                .andExpect(MockMvcResultMatchers.request().asyncStarted())
                .andReturn()

            mockMvc.perform(MockMvcRequestBuilders.asyncDispatch(mvcResult))
                .andExpect(MockMvcResultMatchers.status().isForbidden)
        }

        test("PUT /api/events/{id} by an admin succeeds") {
            tenantSchemaAdapter.provisionPlatformSchema()
            tenantSchemaAdapter.provisionTenantSchema("public")

            jdbcTemplate.execute(
                """
                INSERT INTO public.teams (id, name, slug, schema_name)
                VALUES ('$TEAM_ID'::uuid, 'Test Team', 'test-team', 'public')
                ON CONFLICT DO NOTHING
            """
            )
            jdbcTemplate.execute(
                """
                INSERT INTO public.users (id, email, display_name)
                VALUES ('$JAN_USER_ID'::uuid, 'jan@test.com', 'Jan de Vries')
                ON CONFLICT DO NOTHING
            """
            )
            jdbcTemplate.execute(
                "SELECT public.tb_add_member('$TEAM_ID'::uuid, '$JAN_USER_ID'::uuid, 'ADMIN', 'Setter')"
            )

            val eventTypeId = jdbcTemplate.queryForObject(
                "SELECT uuid FROM public.event_types WHERE name = 'Training'",
                UUID::class.java,
            )

            val eventId = UUID.randomUUID()
            jdbcTemplate.execute(
                """
                INSERT INTO public.events (uuid, event_type_id, title, start_time, end_time, created_by_member_id, created_at, updated_at)
                VALUES ('$eventId'::uuid,
                    (SELECT id FROM public.event_types WHERE name = 'Training'),
                    'Original Title', '2026-07-01 20:00:00+00', '2026-07-01 22:00:00+00',
                    '$JAN_USER_ID'::uuid, now(), now())
            """
            )

            val mvcResult = mockMvc.perform(
                MockMvcRequestBuilders.put("/api/events/$eventId")
                    .with(loginAs(JAN_USER_ID, tenant = "public"))
                    
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(
                        """
                        {
                          "eventTypeId": "$eventTypeId",
                          "title": "Updated by admin",
                          "description": null,
                          "startTime": "2026-08-01T20:00:00Z",
                          "endTime": "2026-08-01T22:00:00Z",
                          "location": null
                        }
                        """.trimIndent()
                    ),
            )
                .andExpect(MockMvcResultMatchers.request().asyncStarted())
                .andReturn()

            mockMvc.perform(MockMvcRequestBuilders.asyncDispatch(mvcResult))
                .andExpect(MockMvcResultMatchers.status().isOk)
                .andExpect(MockMvcResultMatchers.jsonPath("$.events[0].title").value("Updated by admin"))
        }

        test("DELETE /api/events/{id} by an admin succeeds") {
            tenantSchemaAdapter.provisionPlatformSchema()
            tenantSchemaAdapter.provisionTenantSchema("public")

            jdbcTemplate.execute(
                """
                INSERT INTO public.teams (id, name, slug, schema_name)
                VALUES ('$TEAM_ID'::uuid, 'Test Team', 'test-team', 'public')
                ON CONFLICT DO NOTHING
            """
            )
            jdbcTemplate.execute(
                """
                INSERT INTO public.users (id, email, display_name)
                VALUES ('$JAN_USER_ID'::uuid, 'jan@test.com', 'Jan de Vries')
                ON CONFLICT DO NOTHING
            """
            )
            jdbcTemplate.execute(
                "SELECT public.tb_add_member('$TEAM_ID'::uuid, '$JAN_USER_ID'::uuid, 'ADMIN', 'Setter')"
            )

            val eventId = UUID.randomUUID()
            jdbcTemplate.execute(
                """
                INSERT INTO public.events (uuid, event_type_id, title, start_time, end_time, created_by_member_id, created_at, updated_at)
                VALUES ('$eventId'::uuid,
                    (SELECT id FROM public.event_types WHERE name = 'Training'),
                    'To Be Deleted', '2026-07-01 20:00:00+00', '2026-07-01 22:00:00+00',
                    '$JAN_USER_ID'::uuid, now(), now())
            """
            )

            val mvcResult = mockMvc.perform(
                MockMvcRequestBuilders.delete("/api/events/$eventId")
                    .with(loginAs(JAN_USER_ID, tenant = "public")),
            )
                .andExpect(MockMvcResultMatchers.request().asyncStarted())
                .andReturn()

            mockMvc.perform(MockMvcRequestBuilders.asyncDispatch(mvcResult))
                .andExpect(MockMvcResultMatchers.status().isNoContent)

            val remaining = jdbcTemplate.queryForObject(
                "SELECT count(*) FROM public.events WHERE uuid = '$eventId'::uuid",
                Long::class.java,
            )
            remaining shouldBe 0L
        }

        test("GET /api/events/{id} roleBreakdown groups a member with no position under 'Unassigned'") {
            tenantSchemaAdapter.provisionPlatformSchema()
            tenantSchemaAdapter.provisionTenantSchema("public")

            val noPositionUserId = "b0000000-0000-0000-0000-0000000000c1"
            jdbcTemplate.execute(
                """
                INSERT INTO public.teams (id, name, slug, schema_name)
                VALUES ('$TEAM_ID'::uuid, 'Test Team', 'test-team', 'public')
                ON CONFLICT DO NOTHING
            """
            )
            jdbcTemplate.execute(
                """
                INSERT INTO public.users (id, email, display_name)
                VALUES ('$noPositionUserId'::uuid, 'nopos@test.com', 'No Position')
                ON CONFLICT DO NOTHING
            """
            )
            jdbcTemplate.execute(
                "SELECT public.tb_add_member('$TEAM_ID'::uuid, '$noPositionUserId'::uuid, 'USER', NULL)"
            )

            val eventId = UUID.randomUUID()
            jdbcTemplate.execute(
                """
                INSERT INTO public.events (uuid, event_type_id, title, start_time, end_time, created_by_member_id, created_at, updated_at)
                VALUES ('$eventId'::uuid,
                    (SELECT id FROM public.event_types WHERE name = 'Training'),
                    'Unassigned Bucket Test', '2026-07-01 20:00:00+00', '2026-07-01 22:00:00+00',
                    '$noPositionUserId'::uuid, now(), now())
            """
            )
            insertAttendance(eventId, noPositionUserId)

            val mvcResult = mockMvc.perform(
                MockMvcRequestBuilders.get("/api/events/$eventId")
                    .with(loginAs(noPositionUserId, tenant = "public")),
            )
                .andExpect(MockMvcResultMatchers.request().asyncStarted())
                .andReturn()

            mockMvc.perform(MockMvcRequestBuilders.asyncDispatch(mvcResult))
                .andExpect(MockMvcResultMatchers.status().isOk)
                .andExpect(
                    MockMvcResultMatchers.jsonPath("$.attendances[?(@.userId=='${mid(noPositionUserId)}')].role").value("Unassigned"),
                )
                .andExpect(MockMvcResultMatchers.jsonPath("$.attendanceSummary.roleBreakdown[0].role").value("Unassigned"))
                .andExpect(MockMvcResultMatchers.jsonPath("$.attendanceSummary.roleBreakdown[0].attending").value(1))
        }

        test("POST /api/events with a missing required field returns 400, not a raw 500") {
            tenantSchemaAdapter.provisionPlatformSchema()
            tenantSchemaAdapter.provisionTenantSchema("public")

            jdbcTemplate.execute(
                """
                INSERT INTO public.teams (id, name, slug, schema_name)
                VALUES ('$TEAM_ID'::uuid, 'Test Team', 'test-team', 'public')
                ON CONFLICT DO NOTHING
            """
            )
            jdbcTemplate.execute(
                """
                INSERT INTO public.users (id, email, display_name)
                VALUES ('$JAN_USER_ID'::uuid, 'jan@test.com', 'Jan de Vries')
                ON CONFLICT DO NOTHING
            """
            )
            jdbcTemplate.execute(
                "SELECT public.tb_add_member('$TEAM_ID'::uuid, '$JAN_USER_ID'::uuid, 'ADMIN', 'Setter')"
            )

            val eventTypeId = jdbcTemplate.queryForObject(
                "SELECT uuid FROM public.event_types WHERE name = 'Training'",
                UUID::class.java,
            )

            // endTime is required by the contract but omitted here — a malformed request must be a
            // client error (400), never surface as an unhandled deserialization crash (500).
            val mvcResult = mockMvc.perform(
                MockMvcRequestBuilders.post("/api/events")
                    .with(loginAs(JAN_USER_ID, tenant = "public"))
                    
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(
                        """
                        {
                          "eventTypeId": "$eventTypeId",
                          "title": "No end time",
                          "description": null,
                          "startTime": "2026-08-01T20:00:00Z",
                          "location": null
                        }
                        """.trimIndent()
                    ),
            ).andReturn()

            // The failure may surface synchronously (arg resolution) or via async dispatch depending
            // on where Wirespec deserializes the body — handle both so the test asserts status, not timing.
            val status = if (mvcResult.request.isAsyncStarted) {
                mockMvc.perform(MockMvcRequestBuilders.asyncDispatch(mvcResult)).andReturn().response.status
            } else {
                mvcResult.response.status
            }

            status shouldBe 400
        }

        test("POST /api/events with a title of 201 code points returns 400, not a 500") {
            tenantSchemaAdapter.provisionPlatformSchema()
            tenantSchemaAdapter.provisionTenantSchema("public")

            jdbcTemplate.execute(
                """
                INSERT INTO public.teams (id, name, slug, schema_name)
                VALUES ('$TEAM_ID'::uuid, 'Test Team', 'test-team', 'public')
                ON CONFLICT DO NOTHING
            """
            )
            jdbcTemplate.execute(
                """
                INSERT INTO public.users (id, email, display_name)
                VALUES ('$JAN_USER_ID'::uuid, 'jan@test.com', 'Jan de Vries')
                ON CONFLICT DO NOTHING
            """
            )
            jdbcTemplate.execute(
                "SELECT public.tb_add_member('$TEAM_ID'::uuid, '$JAN_USER_ID'::uuid, 'ADMIN', 'Setter')"
            )

            val eventTypeId = jdbcTemplate.queryForObject(
                "SELECT uuid FROM public.event_types WHERE name = 'Training'",
                UUID::class.java,
            )
            val title = "t".repeat(200) + "\uD83C\uDFD0"

            val mvcResult = mockMvc.perform(
                MockMvcRequestBuilders.post("/api/events")
                    .with(loginAs(JAN_USER_ID, tenant = "public"))
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(
                        """
                        {
                          "eventTypeId": "$eventTypeId",
                          "title": "$title",
                          "description": null,
                          "startTime": "2026-08-01T20:00:00Z",
                          "endTime": "2026-08-01T22:00:00Z",
                          "location": null
                        }
                        """.trimIndent()
                    ),
            ).andReturn()

            val response = if (mvcResult.request.isAsyncStarted) {
                mockMvc.perform(MockMvcRequestBuilders.asyncDispatch(mvcResult)).andReturn().response
            } else {
                mvcResult.response
            }

            response.status shouldBe 400
            response.contentAsString shouldBe """{"error":"Event title must be at most 200 characters"}"""
        }

        test("GET /api/events carries every member's attendance, still in one query (no N+1)") {
            tenantSchemaAdapter.provisionPlatformSchema()
            tenantSchemaAdapter.provisionTenantSchema("public")

            jdbcTemplate.execute(
                """
                INSERT INTO public.teams (id, name, slug, schema_name)
                VALUES ('$TEAM_ID'::uuid, 'Test Team', 'test-team', 'public')
                ON CONFLICT DO NOTHING
            """
            )
            jdbcTemplate.execute(
                """
                INSERT INTO public.users (id, email, display_name)
                VALUES ('$JAN_USER_ID'::uuid, 'jan@test.com', 'Jan de Vries')
                ON CONFLICT DO NOTHING
            """
            )
            jdbcTemplate.execute(
                """
                INSERT INTO public.users (id, email, display_name)
                VALUES ('$LISA_USER_ID'::uuid, 'lisa@test.com', 'Lisa Bakker')
                ON CONFLICT DO NOTHING
            """
            )
            jdbcTemplate.execute(
                "SELECT public.tb_add_member('$TEAM_ID'::uuid, '$JAN_USER_ID'::uuid, 'USER', 'Setter')"
            )
            jdbcTemplate.execute(
                "SELECT public.tb_add_member('$TEAM_ID'::uuid, '$LISA_USER_ID'::uuid, 'USER', 'Libero')"
            )

            repeat(3) { i ->
                val eventId = UUID.randomUUID()
                jdbcTemplate.execute(
                    """
                    INSERT INTO public.events (uuid, event_type_id, title, start_time, end_time, created_by_member_id, created_at, updated_at)
                    VALUES ('$eventId'::uuid,
                        (SELECT id FROM public.event_types WHERE name = 'Training'),
                        'N+1 Guard $i', '2050-07-0${i + 1} 20:00:00+00', '2050-07-0${i + 1} 22:00:00+00',
                        '$JAN_USER_ID'::uuid, now(), now())
                """
                )
                insertAttendance(eventId, JAN_USER_ID)
            }

            Mockito.clearInvocations(attendanceRepository)

            val mvcResult = mockMvc.perform(
                MockMvcRequestBuilders.get("/api/events?include-past=true")
                    .with(loginAs(JAN_USER_ID, tenant = "public")),
            )
                .andExpect(MockMvcResultMatchers.request().asyncStarted())
                .andReturn()

            val body = mockMvc.perform(MockMvcRequestBuilders.asyncDispatch(mvcResult))
                .andExpect(MockMvcResultMatchers.status().isOk)
                .andReturn().response.contentAsString

            val guarded = ObjectMapper().readTree(body)["events"].first { it["title"].asText() == "N+1 Guard 0" }
            val entries = guarded["attendances"].associateBy { it["userId"].asText() }
            entries.getValue(mid(JAN_USER_ID))["state"].asText() shouldBe "ATTENDING"

            val lisa = entries.getValue(mid(LISA_USER_ID))
            lisa["displayName"].asText() shouldBe "Lisa Bakker"
            lisa["state"].asText() shouldBe "NOT_RESPONDED"
            lisa.has("changedBy") shouldBe true
            lisa["changedBy"].isNull shouldBe true
            lisa["updatedAt"].isNull shouldBe true

            // One batched query for every listed event and nothing else — no per-event fetch, which is
            // exactly the N+1 this projection removes (reverting to findByEventId-per-event fails here).
            // Carrying the full entries must not cost a query: they come out of the same projection.
            Mockito.verify(attendanceRepository, Mockito.times(1)).findByEventIds(ArgumentMatchers.anyList())
            Mockito.verifyNoMoreInteractions(attendanceRepository)
        }
    }

    private fun insertAttendance(
        eventId: UUID,
        userId: String,
        state: String = "ATTENDING",
        changedBy: String = userId,
    ) {
        jdbcTemplate.execute(
            """
            INSERT INTO public.attendances (uuid, event_id, member_id, state, updated_at, changed_by_member_id)
            VALUES (gen_random_uuid(),
                (SELECT id FROM public.events WHERE uuid = '$eventId'::uuid),
                '${mid(userId)}'::uuid, '$state', now(), '${mid(changedBy)}'::uuid)
        """
        )
    }

    private fun mid(userId: String) = jdbcTemplate.memberIdOf(userId)
}
