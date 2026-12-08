package com.github.zzave.teambalance.api.domain.model

import java.time.Instant

data class BunqConnection(
    val accountId: BunqAccountId?,
    val grant: EncryptedToken,
    /** Audit only: who connected it. It grants that user nothing, and the connection survives their leaving. */
    val connectedBy: MemberId,
    val connectedAt: Instant,
)
