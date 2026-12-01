package com.github.zzave.teambalance.api.domain.model

import java.time.Duration
import java.time.Instant

data class MoneyPoolRetention(
    val refresh: Duration,
    val expire: Duration,
    val retryAfter: Duration,
)

data class RememberedMoneyPool(val value: MoneyPool, val readAt: Instant, val retryNotBefore: Instant? = null) {

    fun keptFor(now: Instant, retention: MoneyPoolRetention): Duration? =
        when (value) {
            is MoneyPool.Connected -> Duration.between(now, readAt.plus(retention.expire)).coerceAtLeast(Duration.ZERO)
            MoneyPool.Unavailable -> retention.retryAfter
            else -> null
        }

    /** A [MoneyPool.Rejected] stays so until the Admin connects again, so Bunq is not asked about it. */
    fun mayBeReloaded(): Boolean = value != MoneyPool.Rejected

    fun reloaded(answer: MoneyPool, now: Instant, retention: MoneyPoolRetention): RememberedMoneyPool =
        if (answer == MoneyPool.Unavailable && value is MoneyPool.Connected) {
            RememberedMoneyPool(value, readAt, retryNotBefore = now.plus(retention.retryAfter))
        } else {
            readNow(answer, now)
        }

    fun reloadFailed(now: Instant, retention: MoneyPoolRetention): RememberedMoneyPool =
        reloaded(MoneyPool.Unavailable, now, retention)

    fun retryIsDue(now: Instant): Boolean = retryNotBefore != null && !now.isBefore(retryNotBefore)

    fun isRefreshing(now: Instant, retention: MoneyPoolRetention): Boolean {
        val notWaitingToRetry = retryNotBefore == null || retryIsDue(now)
        return value is MoneyPool.Connected && notWaitingToRetry && now.isAfter(readAt.plus(retention.refresh))
    }

    companion object {
        fun readNow(value: MoneyPool, now: Instant) = RememberedMoneyPool(value, now)
    }
}
