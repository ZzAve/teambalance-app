package com.github.zzave.teambalance.api.domain.model

data class MoneyPoolSettings(
    val enabled: Boolean,
    val beerPrice: BeerPrice? = null,
    val bunqMeLink: BunqMeLink? = null,
) {
    val topUpLink: BunqMeLink? get() = bunqMeLink?.takeIf { enabled && it.isBunqMePage }

    /** A top-up goes to the connected account, the only shared view of the team's money (ADR-0048). */
    fun canTopUp(pool: MoneyPool?): Boolean = pool is MoneyPool.Connected && topUpLink != null
}
