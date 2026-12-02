package com.github.zzave.teambalance.api.infrastructure.persistence

import com.github.zzave.teambalance.api.infrastructure.multitenancy.TenantContext
import io.kotest.assertions.throwables.shouldThrow
import io.kotest.matchers.shouldBe
import org.springframework.transaction.PlatformTransactionManager
import org.springframework.transaction.support.TransactionTemplate
import java.util.concurrent.CountDownLatch
import java.util.concurrent.ExecutionException
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.TimeoutException

/**
 * Runs [first] in a transaction that stays open, then starts [second] (both on the caller's tenant
 * schema) and asserts that [second] waits for [first]'s locks. Commits [first] and returns what
 * [second] threw, or null when it succeeded.
 */
fun runSecondWhileFirstHoldsLocks(
    transactionManager: PlatformTransactionManager,
    first: () -> Unit,
    second: () -> Unit,
): Throwable? {
    val schema = TenantContext.get()
    val firstWritten = CountDownLatch(1)
    val commitFirst = CountDownLatch(1)
    val pool = Executors.newFixedThreadPool(2)
    try {
        val firstTx = pool.submit {
            TenantContext.set(schema)
            TransactionTemplate(transactionManager).executeWithoutResult {
                first()
                firstWritten.countDown()
                commitFirst.await(30, TimeUnit.SECONDS)
            }
        }
        firstWritten.await(30, TimeUnit.SECONDS) shouldBe true
        val secondTx = pool.submit {
            TenantContext.set(schema)
            second()
        }
        // Without a lock to wait on, the second write finishes well within this window.
        shouldThrow<TimeoutException> { secondTx.get(1, TimeUnit.SECONDS) }
        commitFirst.countDown()
        firstTx.get(30, TimeUnit.SECONDS)
        return try {
            secondTx.get(30, TimeUnit.SECONDS)
            null
        } catch (e: ExecutionException) {
            e.cause
        }
    } finally {
        commitFirst.countDown()
        pool.shutdownNow()
    }
}
