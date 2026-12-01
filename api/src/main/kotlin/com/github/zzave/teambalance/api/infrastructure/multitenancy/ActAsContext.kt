package com.github.zzave.teambalance.api.infrastructure.multitenancy

import com.github.zzave.teambalance.api.domain.model.ActAs

object ActAsContext {
    private val current = InheritableThreadLocal<ActAs>()
    private val expired = InheritableThreadLocal<ActAs>()

    fun set(actAs: ActAs) = current.set(actAs)

    fun markLapsed(actAs: ActAs) = expired.set(actAs)

    fun get(): ActAs? = current.get()
    fun lapsed(): ActAs? = expired.get()

    fun clear() {
        current.remove()
        expired.remove()
    }
}
