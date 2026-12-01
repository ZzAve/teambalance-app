package com.github.zzave.teambalance.api.domain.model

import java.util.UUID

object PaymentAttribution {
    fun memberOf(payment: Payment, aliases: List<PaymentAlias>, members: Set<UserId>): UserId? =
        if (payment.direction != PaymentDirection.IN) {
            null
        } else {
            byDescription(payment, members) ?: byIban(payment, aliases) ?: byName(payment, aliases)
        }

    private fun byIban(payment: Payment, aliases: List<PaymentAlias>): UserId? =
        payment.counterpartyIban?.let { iban -> aliases.firstOrNull { it.iban == iban }?.userId }

    private fun byName(payment: Payment, aliases: List<PaymentAlias>): UserId? {
        val key = PaymentAliasName.keyOf(payment.name.value).ifEmpty { return null }
        return aliases.firstOrNull { it.name?.let { n -> PaymentAliasName.keyOf(n.value) } == key }?.userId
    }

    private fun byDescription(payment: Payment, members: Set<UserId>): UserId? {
        val description = payment.description?.value?.takeIf { it.startsWith(TopUpDescription.PREFIX) } ?: return null
        val id = runCatching { UUID.fromString(description.substringAfterLast(TopUpDescription.SEPARATOR).trim()) }.getOrNull()
        return id?.let(::UserId)?.takeIf { it in members }
    }
}
