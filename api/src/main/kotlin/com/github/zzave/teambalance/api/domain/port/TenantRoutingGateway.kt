package com.github.zzave.teambalance.api.domain.port

import com.github.zzave.teambalance.api.domain.model.TenantRouting

interface TenantRoutingGateway {

    /**
     * Pins [routing] for the caller, so the first authenticated burst of requests reads the tenant
     * back instead of several of them racing to memoize it (#205). Pinning it again is harmless.
     */
    fun pinRouting(routing: TenantRouting)

    /**
     * Drops any pinned routing, leaving no tenant rather than a stale one. Sign-in clears before it
     * pins, because pinning is conditional and would otherwise inherit the previous caller's tenant.
     */
    fun clearRouting()
}
