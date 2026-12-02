package com.github.zzave.teambalance.api.infrastructure.persistence

import com.github.zzave.teambalance.api.domain.model.ActAs
import com.github.zzave.teambalance.api.domain.model.ActAsId
import com.github.zzave.teambalance.api.domain.model.ActorKind
import com.github.zzave.teambalance.api.domain.model.TeamId
import com.github.zzave.teambalance.api.domain.model.UserId
import com.github.zzave.teambalance.api.domain.port.ActAsRepository
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.jdbc.core.RowMapper
import org.springframework.stereotype.Repository
import java.sql.Timestamp
import java.time.Instant
import java.util.UUID

/**
 * Reads and writes `public.act_as_sessions` over the raw datasource (via [JdbcTemplate]) —
 * the same reasoning as [JdbcTeamRepositoryAdapter]: the grant is resolved in the request
 * filter, with no tenant set, where tenant-routed jOOQ access fails closed. The explicit `public.`
 * qualification keeps the read reachable regardless of the connection's search_path.
 */
@Repository
class JdbcActAsRepositoryAdapter(
    private val jdbcTemplate: JdbcTemplate,
) : ActAsRepository {

    override fun findOpenFor(userId: UserId): ActAs? =
        jdbcTemplate.query(
            "$SELECT_COLUMNS WHERE created_by = ? AND exited_at IS NULL",
            actAsRow,
            userId.value,
        ).firstOrNull()

    // Capped: this list renders on a screen every member opens, and platform access is a stream with
    // no natural end. A recent window is what the team actually reads; the full history stays in the
    // table for the general audit log (#237) to surface properly.
    override fun findForTeam(teamId: TeamId): List<ActAs> =
        jdbcTemplate.query(
            "$SELECT_COLUMNS WHERE team_id = ? ORDER BY entered_at DESC LIMIT $RECENT_EPISODES",
            actAsRow,
            teamId.value,
        )

    override fun enter(actAs: ActAs) {
        jdbcTemplate.update(
            """
            INSERT INTO public.act_as_sessions
                (id, team_id, created_by, actor_kind, entered_at, last_active_at, expires_at, exited_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """.trimIndent(),
            actAs.id.value,
            actAs.teamId.value,
            actAs.userId.value,
            actAs.actorKind.toDbValue(),
            Timestamp.from(actAs.enteredAt),
            Timestamp.from(actAs.lastActiveAt),
            Timestamp.from(actAs.expiresAt),
            actAs.exitedAt?.let { Timestamp.from(it) },
        )
    }

    // Both transitions are conditional on the row still being open, so a request that read the grant
    // before an exit committed cannot write it back open (or collide with the next episode's open row).
    override fun slide(actAs: ActAs): Boolean =
        jdbcTemplate.update(
            "UPDATE public.act_as_sessions SET last_active_at = ?, expires_at = ? WHERE id = ? AND exited_at IS NULL",
            Timestamp.from(actAs.lastActiveAt),
            Timestamp.from(actAs.expiresAt),
            actAs.id.value,
        ) == 1

    override fun exit(id: ActAsId, exitedAt: Instant): Boolean =
        jdbcTemplate.update(
            "UPDATE public.act_as_sessions SET exited_at = ? WHERE id = ? AND exited_at IS NULL",
            Timestamp.from(exitedAt),
            id.value,
        ) == 1

    private val actAsRow = RowMapper { rs, _ ->
        ActAs(
            id = ActAsId(rs.getObject("id", UUID::class.java)),
            teamId = TeamId(rs.getObject("team_id", UUID::class.java)),
            userId = UserId(rs.getObject("created_by", UUID::class.java)),
            actorKind = rs.getString("actor_kind").toActorKind(),
            enteredAt = rs.getTimestamp("entered_at").toInstant(),
            lastActiveAt = rs.getTimestamp("last_active_at").toInstant(),
            expiresAt = rs.getTimestamp("expires_at").toInstant(),
            exitedAt = rs.getTimestamp("exited_at")?.toInstant(),
        )
    }

    private companion object {
        const val RECENT_EPISODES = 20

        const val SELECT_COLUMNS =
            "SELECT id, team_id, created_by, actor_kind, entered_at, last_active_at, expires_at, exited_at " +
                "FROM public.act_as_sessions"
    }
}
