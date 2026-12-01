package com.github.zzave.teambalance.api.domain.model

@JvmInline
value class PaymentId(val value: String) {
    override fun toString(): String = value
}
