package com.github.zzave.teambalance.api.domain.model

@JvmInline
value class UsageCount(val value: Int) {
    init {
        require(value >= 0) { "A usage count cannot be negative, was $value" }
    }

    override fun toString(): String = value.toString()
}

/**
 * What a position is currently used by, so a delete confirmation can name real numbers instead of
 * gesturing at "some types and members" (#219).
 *
 * A warning, not a veto: the delete proceeds regardless, cascading the targets away and leaving the
 * members Unassigned. This exists so the admin knows what that will cost before they agree to it.
 */
data class PositionUsage(
    val eventTypeCount: UsageCount,
    val eventCount: UsageCount,
    val memberCount: UsageCount,
)
