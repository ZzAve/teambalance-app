package com.github.zzave.teambalance.api.domain.model

import java.util.UUID

/**
 * Decides which member paid (ADR-0046). The signals, strongest first: the description is a top-up
 * description ([TopUpDescription]) whose id belongs to a current member; the counterparty IBAN
 * equals a member's alias IBAN; the counterparty name equals a member's alias name (ignoring capitals and
 * white space). Nothing matches: null.
 *
 * The id in a top-up description is a Member id. Descriptions of payments made before Members got their own id
 * hold the Account id instead; those resolve through [TeamMember.legacyAccountId].
 */
object PaymentAttribution {
    fun memberOf(payment: Payment, aliases: List<PaymentAlias>, members: Collection<TeamMember>): MemberId? =
        if (payment.direction != PaymentDirection.IN) {
            null
        } else {
            byDescription(payment, members) ?: byIban(payment, aliases) ?: byName(payment, aliases)
        }

    private fun byIban(payment: Payment, aliases: List<PaymentAlias>): MemberId? =
        payment.counterpartyIban?.let { iban -> aliases.firstOrNull { it.iban == iban }?.memberId }

    private fun byName(payment: Payment, aliases: List<PaymentAlias>): MemberId? {
        val key = PaymentAliasName.keyOf(payment.name.value).ifEmpty { return null }
        return aliases.firstOrNull { it.name?.let { n -> PaymentAliasName.keyOf(n.value) } == key }?.memberId
    }

    // The id must be a current member, so a made-up one attributes to nobody.
    private fun byDescription(payment: Payment, members: Collection<TeamMember>): MemberId? {
        val id = describedId(payment) ?: return null
        return (members.firstOrNull { it.memberId.value == id } ?: members.firstOrNull { it.legacyAccountId?.value == id })?.memberId
    }

    private fun describedId(payment: Payment): UUID? {
        val description = payment.description?.value?.takeIf { it.startsWith(TopUpDescription.PREFIX) } ?: return null
        return runCatching { UUID.fromString(description.substringAfterLast(TopUpDescription.SEPARATOR).trim()) }.getOrNull()
    }
}
