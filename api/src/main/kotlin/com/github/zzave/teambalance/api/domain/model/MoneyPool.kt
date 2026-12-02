package com.github.zzave.teambalance.api.domain.model

import java.time.LocalDate

sealed interface MoneyPool {
    data object Off : MoneyPool
    data object NotConnected : MoneyPool
    data object Unavailable : MoneyPool
    data object Rejected : MoneyPool
    data class Connected(
        val balance: Money,
        val payments: List<Payment>,
        val historyStart: LocalDate,
        val beerPrice: BeerPrice? = null,
        val beerCount: BeerCount? = null,
    ) : MoneyPool
}

private const val DEFAULT_HISTORY_DAYS = 90L

fun Season.moneyPoolHistoryStart(today: LocalDate): LocalDate =
    start?.takeIf { !it.isAfter(today) } ?: today.minusDays(DEFAULT_HISTORY_DAYS)
