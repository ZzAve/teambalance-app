package com.github.zzave.teambalance.api.domain.model

@JvmInline
value class BeerCount(val value: Long) {
    companion object {
        fun buying(balance: Money, price: BeerPrice) = BeerCount(maxOf(0L, balance.cents) / price.cents)
    }
}
