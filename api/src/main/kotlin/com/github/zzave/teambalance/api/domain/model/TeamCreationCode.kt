package com.github.zzave.teambalance.api.domain.model

import java.time.Instant

/**
 * A platform-level one-time code that gates self-service team creation (#154, ADR-0019). The
 * read-side projection surfaced by the codes-admin CRUD (Slice 4); consumption itself is the atomic
 * UPDATE inside team registration, not modelled here.
 */
data class TeamCreationCode(
    val code: CreationCode,
    val createdAt: Instant,
    val expiresAt: Instant?,
    val consumedAt: Instant?,
    val consumedByUserId: UserId?,
    val createdTeamId: TeamId?,
    val requestedTeamName: TeamName? = null,
    val requestedBy: Email? = null,
)
