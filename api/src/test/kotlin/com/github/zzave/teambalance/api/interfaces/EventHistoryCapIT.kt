package com.github.zzave.teambalance.api.interfaces

import com.github.zzave.teambalance.api.TeamBalanceIT
import com.github.zzave.teambalance.api.application.EventService
import com.github.zzave.teambalance.api.infrastructure.multitenancy.TenantSchemaAdapter
import com.github.zzave.teambalance.api.infrastructure.persistence.SqlStatementRecorder
import io.kotest.matchers.shouldBe
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders
import org.springframework.test.web.servlet.result.MockMvcResultMatchers
import com.github.zzave.teambalance.api.infrastructure.identity.loginAs

private const val TEAM_ID = "a0000000-0000-0000-0000-0000000000ca"
private const val USER_ID = "b0000000-0000-0000-0000-0000000000ca"
private const val SCHEMA = "team_event_cap"

private val CAP = EventService.EVENT_HISTORY_CAP

private const val SEEDED_EVENTS = 510

private val EVENTS_SELECT = Regex("""^select .* from "?events"?(\s|$)""", RegexOption.IGNORE_CASE)

@AutoConfigureMockMvc
class EventHistoryCapIT : TeamBalanceIT() {

    @Autowired
    lateinit var mockMvc: MockMvc

    @Autowired
    lateinit var jdbcTemplate: JdbcTemplate

    @Autowired
    lateinit var tenantSchemaAdapter: TenantSchemaAdapter

    @Autowired
    lateinit var statementRecorder: SqlStatementRecorder

    init {
        test("include-past returns the cap's worth of events, newest first, dropping the oldest history") {
            seedEvents()

            listPastEvents()
                .andExpect(MockMvcResultMatchers.status().isOk)
                .andExpect(MockMvcResultMatchers.jsonPath("$.events.length()").value(CAP))
                .andExpect(MockMvcResultMatchers.jsonPath("$.events[0].title").value("Event 0"))
                .andExpect(MockMvcResultMatchers.jsonPath("$.events[${CAP - 1}].title").value("Event ${CAP - 1}"))
                .andExpect(MockMvcResultMatchers.jsonPath("$.events[?(@.title == 'Event $CAP')]").doesNotExist())
        }

        test("the cap is applied in SQL: only CAP + 1 event rows are ever loaded") {
            seedEvents()

            val rowsLoaded = countingEventRowLoads { listPastEvents() }

            rowsLoaded shouldBe CAP + 1
        }
    }

    private fun listPastEvents() =
        mockMvc.perform(
            MockMvcRequestBuilders.get("/api/events?include-past=true")
                .with(loginAs(USER_ID, tenant = SCHEMA)),
        )
            .andExpect(MockMvcResultMatchers.request().asyncStarted())
            .andReturn()
            .let { mockMvc.perform(MockMvcRequestBuilders.asyncDispatch(it)) }

    private fun countingEventRowLoads(block: () -> Unit): Int =
        statementRecorder.recording(block)
            .filter { EVENTS_SELECT.containsMatchIn(it.sql) }
            .sumOf { it.rowsFetched }

    private fun seedEvents() {
        tenantSchemaAdapter.provisionPlatformSchema()
        tenantSchemaAdapter.provisionTenantSchema(SCHEMA)
        jdbcTemplate.execute(
            """
            INSERT INTO public.teams (id, name, slug, schema_name)
            VALUES ('$TEAM_ID'::uuid, 'Cap Team', 'cap-team', '$SCHEMA')
            ON CONFLICT DO NOTHING
            """,
        )
        jdbcTemplate.execute(
            """
            INSERT INTO public.users (id, email, display_name)
            VALUES ('$USER_ID'::uuid, 'cap-member@test.com', 'Cap Member')
            ON CONFLICT DO NOTHING
            """,
        )
        jdbcTemplate.execute("SELECT public.tb_add_member('$TEAM_ID'::uuid, '$USER_ID'::uuid, 'ADMIN', 'Setter')")

        jdbcTemplate.update("DELETE FROM $SCHEMA.events")
        jdbcTemplate.update(
            """
            INSERT INTO $SCHEMA.events (uuid, event_type_id, title, start_time, end_time, created_by, created_at, updated_at)
            SELECT gen_random_uuid(),
                   (SELECT id FROM $SCHEMA.event_types WHERE name = 'Training'),
                   'Event ' || i,
                   TIMESTAMPTZ '2026-01-01 20:00:00+00' - (i || ' days')::interval,
                   TIMESTAMPTZ '2026-01-01 22:00:00+00' - (i || ' days')::interval,
                   '$USER_ID'::uuid, now(), now()
            FROM generate_series(0, ${SEEDED_EVENTS - 1}) AS i
            """,
        )
    }
}
