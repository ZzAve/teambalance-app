package com.github.zzave.teambalance.api.domain.model

import java.time.Instant
import java.util.UUID

data class Invitation(
    val id: UUID,
    val teamId: TeamId,
    val role: Role,
    val consumedAt: Instant?,
    val tokenHash: TokenHash,
    val encryptedToken: EncryptedToken?,
    val createdBy: UserId,
    val expiresAt: Instant,
    val createdAt: Instant,
)
