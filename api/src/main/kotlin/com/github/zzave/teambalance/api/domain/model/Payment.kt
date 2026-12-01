package com.github.zzave.teambalance.api.domain.model

import java.time.LocalDate

enum class PaymentDirection { IN, OUT }

data class Payment(
    val id: PaymentId,
    val date: LocalDate,
    val name: PaymentName,
    val amount: Money,
    val direction: PaymentDirection,
    val counterpartyIban: Iban? = null,
    val description: PaymentDescription? = null,
    val memberId: UserId? = null,
    val counterpartyName: PaymentName? = null,
    val outOfPocket: Boolean = false,
) {
    override fun toString(): String = "Payment(date=$date, amount=$amount, direction=$direction)"
}
