package com.github.zzave.teambalance.api.domain.model

import com.github.zzave.teambalance.api.domain.exception.InvalidTeamRequestTextException
import com.github.zzave.teambalance.api.domain.exception.TeamRequestNotPendingException
import java.time.Instant
import java.util.UUID

/**
 * Where a team request stands (ADR-0047). A request starts [Pending]; a Platform Admin decides it once,
 * into [Approved] or [Rejected], and a decision is final. [TeamRequestEntry.approve] and
 * [TeamRequestEntry.reject] are the only transitions.
 */
sealed interface TeamRequestState {
    /** True while the request blocks a new one: pending, or approved with a code that can still be used. */
    fun isOpen(now: Instant): Boolean

    fun usableCode(now: Instant): CreationCode? = null

    data object Pending : TeamRequestState {
        override fun isOpen(now: Instant) = true
    }

    /**
     * [code] is the minted code row as it is now (usable, consumed or expired). It is null only for a request
     * whose code was deleted before V020 made a request's code impossible to delete.
     */
    data class Approved(val decidedAt: Instant, val code: TeamCreationCode?) : TeamRequestState {
        override fun isOpen(now: Instant) = usableCode(now) != null

        override fun usableCode(now: Instant): CreationCode? =
            code?.takeIf { it.consumedAt == null && (it.expiresAt == null || it.expiresAt > now) }?.code
    }

    data class Rejected(val decidedAt: Instant, val reason: TeamRequestReason?) : TeamRequestState {
        override fun isOpen(now: Instant) = false
    }
}

data class TeamRequestEntry(
    val id: UUID,
    val requesterId: UserId,
    val requesterEmail: Email,
    val teamName: TeamName,
    val purpose: TeamRequestPurpose,
    val requestedAt: Instant,
    val state: TeamRequestState,
) {
    fun approve(decidedAt: Instant, code: TeamCreationCode): TeamRequestState.Approved = when (state) {
        TeamRequestState.Pending -> TeamRequestState.Approved(decidedAt, code)
        is TeamRequestState.Approved, is TeamRequestState.Rejected -> throw TeamRequestNotPendingException(id)
    }

    fun reject(decidedAt: Instant, reason: TeamRequestReason?): TeamRequestState.Rejected = when (state) {
        TeamRequestState.Pending -> TeamRequestState.Rejected(decidedAt, reason)
        is TeamRequestState.Approved, is TeamRequestState.Rejected -> throw TeamRequestNotPendingException(id)
    }

    companion object {
        const val CODE_VALIDITY_DAYS = 30L
    }
}

@JvmInline
value class TeamRequestPurpose private constructor(val value: String) {
    override fun toString(): String = value

    companion object {
        const val MAX_LENGTH = 1000

        operator fun invoke(raw: String): TeamRequestPurpose {
            val purpose = raw.trim()
            if (purpose.isEmpty() || purpose.length > MAX_LENGTH) {
                throw InvalidTeamRequestTextException("Purpose must be 1 to $MAX_LENGTH characters", "INVALID_PURPOSE")
            }
            return TeamRequestPurpose(purpose)
        }
    }
}

@JvmInline
value class TeamRequestReason private constructor(val value: String) {
    override fun toString(): String = value

    companion object {
        const val MAX_LENGTH = 500

        fun ofOrNull(raw: String?): TeamRequestReason? {
            val reason = raw?.trim()?.ifEmpty { null } ?: return null
            if (reason.length > MAX_LENGTH) {
                throw InvalidTeamRequestTextException("Reason must be at most $MAX_LENGTH characters", "INVALID_REASON")
            }
            return TeamRequestReason(reason)
        }
    }
}
