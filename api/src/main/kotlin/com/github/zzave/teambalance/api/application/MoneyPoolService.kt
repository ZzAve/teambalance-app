package com.github.zzave.teambalance.api.application

import com.github.zzave.teambalance.api.domain.exception.DemoTopUpLinkLockedException
import com.github.zzave.teambalance.api.domain.model.CachedMoneyPool
import com.github.zzave.teambalance.api.domain.model.MoneyPool
import com.github.zzave.teambalance.api.domain.model.MoneyPoolOverview
import com.github.zzave.teambalance.api.domain.model.MoneyPoolSettings
import com.github.zzave.teambalance.api.domain.model.PaymentAttribution
import com.github.zzave.teambalance.api.domain.model.PaymentName
import com.github.zzave.teambalance.api.domain.model.TeamId
import com.github.zzave.teambalance.api.domain.model.UserId
import com.github.zzave.teambalance.api.domain.model.BeerCount
import com.github.zzave.teambalance.api.domain.model.moneyPoolHistoryStart
import com.github.zzave.teambalance.api.domain.port.BunqConnectionRepository
import com.github.zzave.teambalance.api.domain.port.MoneyPoolCacheGateway
import com.github.zzave.teambalance.api.domain.port.MoneyPoolSettingsRepository
import com.github.zzave.teambalance.api.domain.port.OutOfPocketExpenseRepository
import com.github.zzave.teambalance.api.domain.port.ReceiptRepository
import com.github.zzave.teambalance.api.domain.port.PaymentAliasRepository
import com.github.zzave.teambalance.api.domain.port.SeasonRepository
import com.github.zzave.teambalance.api.domain.port.TeamMemberRepository
import java.time.Clock
import java.time.LocalDate

class MoneyPoolService(
    private val settingsRepository: MoneyPoolSettingsRepository,
    private val connectionRepository: BunqConnectionRepository,
    private val authorizationService: AuthorizationService,
    private val cache: MoneyPoolCacheGateway,
    private val receiptRepository: ReceiptRepository,
    private val outOfPocketExpenseRepository: OutOfPocketExpenseRepository,
    private val paymentAliasRepository: PaymentAliasRepository,
    private val teamMemberRepository: TeamMemberRepository,
    private val seasonRepository: SeasonRepository,
    private val clock: Clock,
    private val demoTeam: TeamId? = null,
) {
    fun getMoneyPool(teamId: TeamId, viewerId: UserId): MoneyPoolOverview {
        val settings = settingsRepository.get()
        val cached = if (settings.enabled) {
            connectionRepository.find()?.accountId?.let { cache.read(teamId, it) }
                ?: CachedMoneyPool(MoneyPool.NotConnected, refreshing = false)
        } else {
            CachedMoneyPool(MoneyPool.Off, refreshing = false)
        }
        val pool = cached.pool.withBeerFigures(settings).withMembers(teamId, viewerId)
        val canTopUp = pool is MoneyPool.Connected && settings.topUpLink != null
        if (pool == MoneyPool.Off) return MoneyPoolOverview(pool, canTopUp, cached.refreshing)

        val connected = pool as? MoneyPool.Connected
        val historyStart = connected?.historyStart ?: seasonRepository.get().moneyPoolHistoryStart(LocalDate.now(clock))
        val expenses = outOfPocketExpenseRepository.findSince(historyStart).map { it.toPayment() }
        val payments = (expenses + connected?.payments.orEmpty()).sortedByDescending { it.date }
        return MoneyPoolOverview(
            pool = pool,
            canTopUp = canTopUp,
            refreshing = cached.refreshing,
            payments = payments,
            receiptVersions = receiptRepository.findVersions(payments.map { it.id }),
            historyStart = historyStart,
        )
    }

    fun isEnabled(): Boolean = settingsRepository.get().enabled

    fun getSettings(callerId: UserId, teamId: TeamId): MoneyPoolSettings {
        authorizationService.requireAdmin(callerId, teamId)
        return settingsRepository.get()
    }

    fun updateSettings(callerId: UserId, teamId: TeamId, settings: MoneyPoolSettings): MoneyPoolSettings {
        authorizationService.requireAdmin(callerId, teamId)
        if (teamId == demoTeam && settings.bunqMeLink != settingsRepository.get().bunqMeLink) throw DemoTopUpLinkLockedException()
        return settingsRepository.save(settings)
    }

    private fun MoneyPool.withBeerFigures(settings: MoneyPoolSettings): MoneyPool =
        if (this is MoneyPool.Connected) {
            copy(beerPrice = settings.beerPrice, beerCount = settings.beerPrice?.let { BeerCount.buying(balance, it) })
        } else {
            this
        }

    private fun MoneyPool.withMembers(teamId: TeamId, viewerId: UserId): MoneyPool {
        if (this !is MoneyPool.Connected || payments.isEmpty()) return this
        val aliases = paymentAliasRepository.findAll()
        val members = teamMemberRepository.findByTeamId(teamId).associateBy { it.userId }
        val viewerIsAdmin = authorizationService.isAdmin(viewerId, teamId)
        return copy(
            payments = payments.map {
                val member = PaymentAttribution.memberOf(it, aliases, members.keys) ?: return@map it
                it.copy(
                    memberId = member,
                    name = members[member]?.let { m -> PaymentName(m.displayName.value) } ?: it.name,
                    counterpartyName = it.name.takeIf { viewerIsAdmin || viewerId == member },
                )
            },
        )
    }
}
