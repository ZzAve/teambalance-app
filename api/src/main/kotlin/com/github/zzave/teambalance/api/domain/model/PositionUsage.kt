package com.github.zzave.teambalance.api.domain.model

@JvmInline
value class UsageCount(val value: Int) {
    init {
        require(value >= 0) { "A usage count cannot be negative, was $value" }
    }

    override fun toString(): String = value.toString()
}

data class PositionUsage(
    val eventTypeCount: UsageCount,
    val eventCount: UsageCount,
    val memberCount: UsageCount,
)
