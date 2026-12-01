package com.github.zzave.teambalance.api.infrastructure.persistence

import com.github.zzave.teambalance.api.infrastructure.multitenancy.TenantContext
import java.util.concurrent.CyclicBarrier
import java.util.concurrent.ExecutionException
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

/**
 * Starts every action on its own thread at the same moment (on the caller's tenant schema) and
 * returns what each one threw, successes left out.
 */
fun runConcurrently(vararg actions: () -> Unit): List<Throwable> {
    val schema = TenantContext.get()
    val barrier = CyclicBarrier(actions.size)
    val pool = Executors.newFixedThreadPool(actions.size)
    try {
        val futures = actions.map { action ->
            pool.submit {
                TenantContext.set(schema)
                barrier.await(30, TimeUnit.SECONDS)
                action()
            }
        }
        return futures.mapNotNull { future ->
            try {
                future.get(30, TimeUnit.SECONDS)
                null
            } catch (e: ExecutionException) {
                e.cause
            }
        }
    } finally {
        pool.shutdownNow()
    }
}
