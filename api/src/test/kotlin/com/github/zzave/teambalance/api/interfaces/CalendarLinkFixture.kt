package com.github.zzave.teambalance.api.interfaces

import com.github.zzave.teambalance.api.domain.model.CalendarLinkId
import com.github.zzave.teambalance.api.domain.model.TeamId
import com.github.zzave.teambalance.api.application.CalendarLinkTokens
import com.github.zzave.teambalance.api.domain.model.CalendarToken
import com.github.zzave.teambalance.api.infrastructure.multitenancy.TenantSchemaAdapter
import org.springframework.jdbc.core.JdbcTemplate
import java.sql.Timestamp
import java.time.Instant
import java.util.UUID

/**
 * The teams, members and events the calendar-link specs run against (ADR-0039).
 *
 * Shared between them because they need the *same* two-team shape — a token minted in one team must
 * be a miss under the other's slug, which needs two real tenant schemas and two sole-membership
 * users — and because the one Testcontainers database is shared with no truncation between specs, so
 * a second set of ids would be a second thing to keep from colliding. Ids are namespaced `c832…` /
 * `b832…` after this feature's ADR for exactly that reason.
 */
object CalendarLinkFixture {
    const val ALPHA_TEAM = "c8320000-0000-0000-0000-000000000001"
    const val BETA_TEAM = "c8320000-0000-0000-0000-000000000002"
    const val ALPHA_SCHEMA = "team_cal_alpha"
    const val BETA_SCHEMA = "team_cal_beta"
    const val ALPHA_SLUG = "cal-alpha"
    const val BETA_SLUG = "cal-beta"
    const val ALPHA_NAME = "Calendar Alpha"

    /** Sole member of Alpha, so `loginAs` resolves their Active Team without pinning one. */
    const val ALPHA_MEMBER = "b8320000-0000-0000-0000-000000000001"
    const val BETA_MEMBER = "b8320000-0000-0000-0000-000000000002"

    /** Also an Alpha member; specs deactivate them to prove a departure stops the feed. */
    const val LEAVER = "b8320000-0000-0000-0000-000000000003"

    // The Members those Accounts are (team_members.id, ADR-0051). Pinned so a spec can name them; none equals an Account id.
    const val ALPHA_MEMBER_ID = "b8320000-0000-0000-0000-0000000000a1"
    const val BETA_MEMBER_ID = "b8320000-0000-0000-0000-0000000000a2"
    const val LEAVER_MEMBER_ID = "b8320000-0000-0000-0000-0000000000a3"

    const val TRAINING = "Tuesday training"

    /** Seeded per tenant by V002, with a fixed uuid — so an event edit can name its type. */
    const val TRAINING_TYPE = "c0000000-0000-0000-0000-000000000001"
    const val MATCH_TYPE = "c0000000-0000-0000-0000-000000000002"

    /**
     * When the seeded event was written, fixed and well in the past rather than `now()`.
     *
     * DTSTAMP has one-second resolution, so a spec that seeds at `now()` and then edits within the
     * same second cannot tell the two revisions apart — and "an unedited event stamps its creation"
     * has nothing stable to assert against either.
     */
    const val SEEDED_AT = "2026-01-02T09:00:00Z"
    const val TRAINING_START = "2099-01-06T18:30:00Z"

    const val TRAINING_ID = "c8320000-0000-0000-0000-0000000000e1"

    fun seed(jdbc: JdbcTemplate, schemas: TenantSchemaAdapter) {
        schemas.provisionPlatformSchema()
        schemas.provisionTenantSchema(ALPHA_SCHEMA)
        schemas.provisionTenantSchema(BETA_SCHEMA)
        team(jdbc, ALPHA_TEAM, ALPHA_NAME, ALPHA_SLUG, ALPHA_SCHEMA)
        team(jdbc, BETA_TEAM, "Calendar Beta", BETA_SLUG, BETA_SCHEMA)
        user(jdbc, ALPHA_MEMBER, "cal-alpha-member@test.com", "Alpha Member")
        user(jdbc, BETA_MEMBER, "cal-beta-member@test.com", "Beta Member")
        user(jdbc, LEAVER, "cal-leaver@test.com", "Cal Leaver")
        // Admin, so CalendarFeedIT can edit an event through the real service and watch the feed move.
        member(jdbc, ALPHA_TEAM, ALPHA_MEMBER, role = "ADMIN", memberId = ALPHA_MEMBER_ID)
        member(jdbc, ALPHA_TEAM, LEAVER, memberId = LEAVER_MEMBER_ID)
        member(jdbc, BETA_TEAM, BETA_MEMBER, memberId = BETA_MEMBER_ID)
        // Every spec starts from no links, since the cap counts rows and the database is shared.
        jdbc.execute("DELETE FROM $ALPHA_SCHEMA.calendar_links")
        jdbc.execute("DELETE FROM $BETA_SCHEMA.calendar_links")
        seedTraining(jdbc)
    }

    private fun seedTraining(jdbc: JdbcTemplate) {
        jdbc.execute("DELETE FROM $ALPHA_SCHEMA.attendances")
        jdbc.execute("DELETE FROM $ALPHA_SCHEMA.events")
        jdbc.update(
            """
            INSERT INTO $ALPHA_SCHEMA.events
                (uuid, event_type_id, title, description, start_time, end_time, location, created_by_member_id,
                 created_at, updated_at)
            SELECT ?::uuid, et.id, ?, 'Bring a ball, and shoes', ?, ?, 'Galgenwaard; hall 1', ?::uuid, ?, ?
            FROM   $ALPHA_SCHEMA.event_types et WHERE et.name = 'Training'
            """,
            TRAINING_ID, TRAINING,
            Timestamp.from(Instant.parse(TRAINING_START)),
            Timestamp.from(Instant.parse("2099-01-06T20:00:00Z")),
            ALPHA_MEMBER_ID,
            Timestamp.from(Instant.parse(SEEDED_AT)),
            Timestamp.from(Instant.parse(SEEDED_AT)),
        )
    }


    fun extraEvent(
        jdbc: JdbcTemplate,
        startsAt: Instant,
        title: String = "Extra",
        id: String = UUID.randomUUID().toString(),
        schema: String = ALPHA_SCHEMA,
        typeId: String = TRAINING_TYPE,
        createdByColumn: String = "created_by_member_id", // an unmigrated schema still has created_by
    ) {
        jdbc.update(
            """
            INSERT INTO $schema.events
                (uuid, event_type_id, title, start_time, end_time, $createdByColumn, created_at, updated_at)
            SELECT ?::uuid, et.id, ?, ?, ?, ?::uuid, ?, ?
            FROM   $schema.event_types et WHERE et.uuid = ?::uuid
            """,
            id,
            title,
            Timestamp.from(startsAt),
            Timestamp.from(startsAt.plusSeconds(5400)),
            ALPHA_MEMBER_ID,
            Timestamp.from(Instant.parse(SEEDED_AT)),
            Timestamp.from(Instant.parse(SEEDED_AT)),
            typeId,
        )
    }

    /** A new Alpha event type, named uniquely because the database is shared between specs. Its uuid. */
    fun eventType(jdbc: JdbcTemplate, name: String, archived: Boolean = false): String {
        val id = UUID.randomUUID().toString()
        jdbc.update(
            "INSERT INTO $ALPHA_SCHEMA.event_types (uuid, name, color, archived) VALUES (?::uuid, ?, '#888888', ?)",
            id, "$name ${id.take(8)}", archived,
        )
        return id
    }

    fun archive(jdbc: JdbcTemplate, typeId: String) {
        jdbc.update("UPDATE $ALPHA_SCHEMA.event_types SET archived = true WHERE uuid = ?::uuid", typeId)
    }

    /** [memberId] is the Member's id (team_members.id), not the Account id. */
    fun answer(
        jdbc: JdbcTemplate,
        memberId: String,
        state: String,
        eventId: String = TRAINING_ID,
        schema: String = ALPHA_SCHEMA,
    ) {
        jdbc.update(
            """
            INSERT INTO $schema.attendances (event_id, member_id, state, changed_by_member_id)
            SELECT e.id, ?::uuid, ?, ?::uuid FROM $schema.events e WHERE e.uuid = ?::uuid
            ON CONFLICT (event_id, member_id) DO UPDATE SET state = EXCLUDED.state
            """,
            memberId, state, memberId, eventId,
        )
    }

    /**
     * A stored link, minted straight into the schema so a spec can choose its expiry and options. The
     * defaults are the "Me" shape (ADR-0040): every answer, prefixed, no suffix.
     */
    fun link(
        jdbc: JdbcTemplate,
        tokens: CalendarLinkTokens,
        schema: String,
        userId: String,
        expiresAt: Instant,
        label: String? = null,
        attendanceStates: List<String> = ALL_STATES,
        showAttendancePrefix: Boolean = true,
        calendarNameSuffix: String? = null,
        eventTypeIds: List<String>? = null,
    ): CalendarToken {
        val token = tokens.mint()
        val id = UUID.randomUUID()
        jdbc.update(
            """
            INSERT INTO $schema.calendar_links
                (id, user_id, token_hash, token_encrypted, label, created_at, expires_at,
                 show_attendance_prefix, calendar_name_suffix)
            VALUES (?::uuid, ?::uuid, ?, ?, ?, ?, ?, ?, ?)
            """,
            id, userId, tokens.hash(token.value).value,
            tokens.conceal(token, TeamId(UUID.fromString(teamOf(schema))), CalendarLinkId(id)).value,
            label, Timestamp.from(Instant.now()), Timestamp.from(expiresAt),
            showAttendancePrefix, calendarNameSuffix,
        )
        attendanceStates.forEach { state ->
            jdbc.update(
                "INSERT INTO $schema.calendar_link_attendance_states (link_id, state) VALUES (?::uuid, ?)",
                id, state,
            )
        }
        eventTypeIds?.forEach { typeId ->
            jdbc.update(
                """
                INSERT INTO $schema.calendar_link_event_types (link_id, event_type_id)
                SELECT ?::uuid, et.id FROM $schema.event_types et WHERE et.uuid = ?::uuid
                """,
                id, typeId,
            )
        }
        return token
    }

    val ALL_STATES = listOf("ATTENDING", "MAYBE", "ABSENT", "NOT_RESPONDED")

    fun team(jdbc: JdbcTemplate, id: String, name: String, slug: String, schema: String) {
        jdbc.execute(
            "INSERT INTO public.teams (id, name, slug, schema_name) " +
                "VALUES ('$id'::uuid, '$name', '$slug', '$schema') ON CONFLICT DO NOTHING",
        )
    }

    fun user(jdbc: JdbcTemplate, id: String, email: String, name: String) {
        jdbc.execute(
            "INSERT INTO public.users (id, email, display_name) VALUES ('$id'::uuid, '$email', '$name') " +
                "ON CONFLICT (id) DO UPDATE SET display_name = EXCLUDED.display_name",
        )
    }

    private fun teamOf(schema: String) = when (schema) {
        ALPHA_SCHEMA -> ALPHA_TEAM
        BETA_SCHEMA -> BETA_TEAM
        else -> error("No team for schema $schema")
    }

    fun member(jdbc: JdbcTemplate, teamId: String, userId: String, role: String = "USER", memberId: String? = null) {
        jdbc.execute(
            "SELECT public.tb_add_member('$teamId'::uuid, '$userId'::uuid, '$role', NULL, " +
                (memberId?.let { "'$it'::uuid" } ?: "NULL") + ")",
        )
        jdbc.execute(
            "UPDATE public.team_members SET active = true, role = '$role' " +
                "WHERE team_id = '$teamId'::uuid AND user_id = '$userId'::uuid",
        )
    }
}
