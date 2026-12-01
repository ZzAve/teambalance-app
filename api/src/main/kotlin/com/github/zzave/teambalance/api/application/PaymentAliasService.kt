package com.github.zzave.teambalance.api.application

import com.github.zzave.teambalance.api.domain.exception.PaymentAliasNotFoundException
import com.github.zzave.teambalance.api.domain.model.Iban
import com.github.zzave.teambalance.api.domain.model.PaymentAlias
import com.github.zzave.teambalance.api.domain.model.PaymentAliasId
import com.github.zzave.teambalance.api.domain.model.PaymentAliasName
import com.github.zzave.teambalance.api.domain.model.TeamId
import com.github.zzave.teambalance.api.domain.model.UserId
import com.github.zzave.teambalance.api.domain.port.PaymentAliasRepository

class PaymentAliasService(
    private val paymentAliasRepository: PaymentAliasRepository,
    private val authorizationService: AuthorizationService,
) {
    fun list(callerId: UserId, teamId: TeamId, ownerId: UserId): List<PaymentAlias> {
        requireMayManage(callerId, teamId, ownerId)
        return paymentAliasRepository.findByUser(ownerId)
    }

    fun create(callerId: UserId, teamId: TeamId, ownerId: UserId, name: String?, iban: String?): PaymentAlias {
        requireMayManage(callerId, teamId, ownerId)
        return aliasOf(PaymentAliasId.random(), ownerId, name, iban).also(paymentAliasRepository::insert)
    }

    fun add(alias: PaymentAlias): PaymentAlias = alias.also(paymentAliasRepository::insert)

    @Suppress("LongParameterList")
    fun update(
        callerId: UserId,
        teamId: TeamId,
        ownerId: UserId,
        id: PaymentAliasId,
        name: String?,
        iban: String?,
        clearIban: Boolean,
    ): PaymentAlias {
        requireMayManage(callerId, teamId, ownerId)
        val stored = paymentAliasRepository.findByUser(ownerId).firstOrNull { it.id == id } ?: throw PaymentAliasNotFoundException(id)
        require(!clearIban || iban.isNullOrBlank()) { "Send either a new IBAN or clearIban, not both" }
        val newIban = when {
            clearIban -> null
            iban.isNullOrBlank() -> stored.iban
            else -> Iban.parse(iban)
        }
        val newName = when {
            name == null -> stored.name
            name.isBlank() -> null
            else -> PaymentAliasName.parse(name)
        }
        val alias = PaymentAlias(id, ownerId, newName, newIban)
        if (!paymentAliasRepository.update(alias)) throw PaymentAliasNotFoundException(id)
        return alias
    }

    fun delete(callerId: UserId, teamId: TeamId, ownerId: UserId, id: PaymentAliasId) {
        requireMayManage(callerId, teamId, ownerId)
        if (!paymentAliasRepository.delete(ownerId, id)) throw PaymentAliasNotFoundException(id)
    }

    private fun aliasOf(id: PaymentAliasId, ownerId: UserId, name: String?, iban: String?) = PaymentAlias(
        id = id,
        userId = ownerId,
        name = name?.takeIf(String::isNotBlank)?.let(PaymentAliasName::parse),
        iban = iban?.takeIf(String::isNotBlank)?.let(Iban::parse),
    )

    fun requireMayManage(callerId: UserId, teamId: TeamId, ownerId: UserId) {
        if (callerId == ownerId) {
            authorizationService.requireMember(callerId, teamId)
        } else {
            authorizationService.requireAdmin(callerId, teamId)
        }
        authorizationService.requireRealMember(ownerId, teamId)
    }
}
