package com.github.zzave.teambalance.api.infrastructure.multitenancy

import java.util.UUID

object CurrentTeamContext {
    private val current = InheritableThreadLocal<UUID>()

    fun set(teamId: UUID) = current.set(teamId)
    fun get(): UUID? = current.get()
    fun clear() = current.remove()
}
