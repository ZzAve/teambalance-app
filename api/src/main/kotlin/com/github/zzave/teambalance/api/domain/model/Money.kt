package com.github.zzave.teambalance.api.domain.model

@JvmInline
value class Money(val cents: Long) {
    override fun toString(): String = cents.toString()
}
