package com.github.zzave.teambalance.api.domain.model

import com.github.zzave.teambalance.api.domain.exception.InvalidPaymentAliasException

object PaymentClaim {
    fun aliasOf(owner: UserId, payment: Payment, useName: Boolean?, useIban: Boolean?): PaymentAlias {
        val wantName = useName != false
        val wantIban = useIban != false
        val name = if (wantName) PaymentAliasName.parseOrNull(payment.name.value) else null
        val nameRequired = useName == true || !wantIban
        if (wantName && name == null && nameRequired) {
            throw InvalidPaymentAliasException("The payment's name is empty or longer than ${PaymentAliasName.MAX_LENGTH} characters")
        }
        return PaymentAlias(PaymentAliasId.random(), owner, name, payment.counterpartyIban.takeIf { wantIban })
    }
}
