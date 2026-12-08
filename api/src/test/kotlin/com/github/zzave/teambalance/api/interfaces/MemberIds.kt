package com.github.zzave.teambalance.api.interfaces

import org.springframework.jdbc.core.JdbcTemplate

/**
 * The Member id (team_members.id, ADR-0051) of an Account. A Member's id is never its Account's id, so a spec that
 * passes an Account id where a Member id is expected tests the wrong thing.
 *
 * Fails when the Account has no Member (in [teamId] when given), and when it has several and no [teamId] says which:
 * a silent fallback to the Account id would turn a wrong fixture into a passing test.
 */
fun JdbcTemplate.memberIdOf(userId: String, teamId: String? = null): String {
    val ids = query(
        "SELECT id::text FROM public.team_members WHERE user_id = ?::uuid AND (?::uuid IS NULL OR team_id = ?::uuid)",
        { rs, _ -> rs.getString(1) },
        userId,
        teamId,
        teamId,
    )
    check(ids.size == 1) { "Expected exactly one Member for Account $userId${teamId?.let { " in team $it" } ?: ""}, found ${ids.size}" }
    return ids.single()
}
