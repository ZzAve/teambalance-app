package com.github.zzave.teambalance.api.domain.port

import com.github.zzave.teambalance.api.domain.model.CreationCode
import com.github.zzave.teambalance.api.domain.model.TeamCreationCode
import java.time.Instant

interface TeamCreationCodeRepository {
    /**
     * True if [code] is currently redeemable at [now] — it exists, is unconsumed, and is unexpired.
     */
    fun isRedeemable(code: CreationCode, now: Instant): Boolean

    /** Every code, newest-created first — the codes-admin list view. */
    fun findAll(): List<TeamCreationCode>

    /** The code with this value, or null if none exists. */
    fun findByCode(code: CreationCode): TeamCreationCode?

    /** Inserts a fresh, unconsumed code and returns it. [expiresAt] null = never expires. */
    fun insert(code: CreationCode, createdAt: Instant, expiresAt: Instant?): TeamCreationCode

    /** Removes the code with this value. No-op if it does not exist. */
    fun delete(code: CreationCode)
}
