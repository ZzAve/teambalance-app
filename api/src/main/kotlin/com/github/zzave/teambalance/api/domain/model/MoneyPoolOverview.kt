package com.github.zzave.teambalance.api.domain.model

import java.time.LocalDate

data class MoneyPoolOverview(
    val pool: MoneyPool,
    val canTopUp: Boolean,
    val refreshing: Boolean,
    val payments: List<Payment> = emptyList(),
    val receiptVersions: Map<PaymentId, String> = emptyMap(),
    val historyStart: LocalDate? = null,
)
