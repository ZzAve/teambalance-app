package com.github.zzave.teambalance.api.domain.port

import com.github.zzave.teambalance.api.domain.model.CreationCode
import com.github.zzave.teambalance.api.domain.model.TeamCreationCode
import java.time.Instant

/**
 * Access to the platform's one-time team-creation codes: the redeemability peek used by create-team,
 * plus the list/insert/delete used by the codes-admin CRUD (#154 Slice 4). Consumption is not here:
 * it must be atomic with the team/member inserts, so it lives in [TeamRegistrationGateway.register]
 * inside that transaction.
 */
interface TeamCreationCodeRepository {
    /**
     * True if [code] is currently redeemable at [now] — it exists, is unconsumed, and is unexpired.
     * A pre-provision peek only: it lets create-team reject an obviously-bad code with a 403 *before*
     * provisioning a schema, so bad-code spam can't accrete orphan schemas. The authoritative,
     * race-free check is the conditional UPDATE in [TeamRegistrationGateway.register].
     */
    fun isRedeemable(code: CreationCode, now: Instant): Boolean

    /** Every code, newest-created first — the codes-admin list view. */
    fun findAll(): List<TeamCreationCode>

    fun findByCode(code: CreationCode): TeamCreationCode?

    /** Inserts a fresh, unconsumed code and returns it. [expiresAt] null = never expires. */
    fun insert(code: CreationCode, createdAt: Instant, expiresAt: Instant?): TeamCreationCode

    /** Removes the code with this value. No-op if it does not exist. */
    fun delete(code: CreationCode)

    /** Sets the expiry of an unconsumed, unexpired code to [at]. No-op for any other code. */
    fun expire(code: CreationCode, at: Instant)
}
