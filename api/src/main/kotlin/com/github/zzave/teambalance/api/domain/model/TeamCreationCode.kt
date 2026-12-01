package com.github.zzave.teambalance.api.domain.model

import java.time.Instant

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
