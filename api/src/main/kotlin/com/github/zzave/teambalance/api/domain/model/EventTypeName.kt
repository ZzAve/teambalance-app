package com.github.zzave.teambalance.api.domain.model

@JvmInline
value class EventTypeName(val value: String) {
    init {
        require(value.length <= MAX_LENGTH) { "Event type name must be at most $MAX_LENGTH characters" }
    }

    override fun toString(): String = value

    companion object {
        const val MAX_LENGTH = 100
    }
}
