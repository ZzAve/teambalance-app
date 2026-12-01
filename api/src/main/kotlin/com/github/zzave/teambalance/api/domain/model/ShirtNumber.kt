package com.github.zzave.teambalance.api.domain.model

@JvmInline
value class ShirtNumber(val value: Int) {
    init {
        require(value in RANGE) { "Shirt number must be between ${RANGE.first} and ${RANGE.last}: $value" }
    }

    override fun toString(): String = value.toString()

    companion object {
        val RANGE = 0..999
    }
}
