package com.github.zzave.teambalance.api.domain.model

import java.time.Instant

data class BunqConnection(
    val accountId: BunqAccountId?,
    val grant: EncryptedToken,
    val connectedBy: UserId,
    val connectedAt: Instant,
)
