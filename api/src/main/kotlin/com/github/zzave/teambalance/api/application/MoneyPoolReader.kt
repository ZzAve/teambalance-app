package com.github.zzave.teambalance.api.application

import com.github.zzave.teambalance.api.domain.exception.BunqGrantRejectedException
import com.github.zzave.teambalance.api.domain.model.BunqAccountId
import com.github.zzave.teambalance.api.domain.model.BunqGrant
import com.github.zzave.teambalance.api.domain.model.MoneyPool
import com.github.zzave.teambalance.api.domain.model.TenantRouting
import com.github.zzave.teambalance.api.domain.model.moneyPoolHistoryStart
import com.github.zzave.teambalance.api.domain.port.BunqConnectionRepository
import com.github.zzave.teambalance.api.domain.port.BunqGateway
import com.github.zzave.teambalance.api.domain.port.SeasonRepository
import com.github.zzave.teambalance.api.domain.port.TenantScopeGateway
import org.slf4j.LoggerFactory
import java.time.Clock
import java.time.LocalDate

class MoneyPoolReader(
    private val connectionRepository: BunqConnectionRepository,
    private val seasonRepository: SeasonRepository,
    private val bunqGateway: BunqGateway,
    private val grantSeal: BunqGrantSeal,
    private val clock: Clock,
    private val tenantScopeGateway: TenantScopeGateway,
) {
    fun read(tenant: TenantRouting, account: BunqAccountId): MoneyPool =
        tenantScopeGateway.within(tenant) {
            val connection = connectionRepository.find()?.takeIf { it.accountId == account }
                ?: return@within MoneyPool.Unavailable
            grantSeal.open(connection.grant, tenant.teamId)?.let { askBunq(it, account) } ?: MoneyPool.Rejected
        }

    @Suppress("TooGenericExceptionCaught")
    private fun askBunq(grant: BunqGrant, account: BunqAccountId): MoneyPool {
        val since = seasonRepository.get().moneyPoolHistoryStart(LocalDate.now(clock))
        return try {
            val balance = bunqGateway.fetchBalance(grant, account)
            MoneyPool.Connected(balance, bunqGateway.fetchPayments(grant, account, since, PAYMENT_LIMIT), since)
        } catch (e: BunqGrantRejectedException) {
            logFailure(e)
            MoneyPool.Rejected
        } catch (e: Exception) {
            logFailure(e)
            MoneyPool.Unavailable
        }
    }

    private fun logFailure(e: Exception) {
        log.warn("Reading the money pool from Bunq failed: ${e.javaClass.simpleName}")
        log.debug("Reading the money pool from Bunq failed", e)
    }

    private val log = LoggerFactory.getLogger(MoneyPoolReader::class.java)

    private companion object {
        const val PAYMENT_LIMIT = 200
    }
}
