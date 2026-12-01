package com.github.zzave.teambalance.api.domain.model

import java.time.Instant
import java.util.UUID

data class BunqOAuthState(
    val id: UUID,
    val tokenHash: TokenHash,
    val teamId: TeamId,
    val adminUserId: UserId,
    val expiresAt: Instant,
    val usedAt: Instant?,
    val createdAt: Instant,
)
