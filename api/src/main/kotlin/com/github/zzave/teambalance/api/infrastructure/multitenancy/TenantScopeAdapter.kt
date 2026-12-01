package com.github.zzave.teambalance.api.infrastructure.multitenancy

import com.github.zzave.teambalance.api.domain.model.SchemaName
import com.github.zzave.teambalance.api.domain.model.TeamId
import com.github.zzave.teambalance.api.domain.model.TenantRouting
import com.github.zzave.teambalance.api.domain.port.TenantScopeGateway
import org.springframework.stereotype.Component

@Component
class TenantScopeAdapter : TenantScopeGateway {

    override fun <T> within(routing: TenantRouting, block: () -> T): T {
        val previousSchema = TenantContext.get().takeIf { TenantContext.isSet() }
        val previousTeam = CurrentTeamContext.get()
        TenantContext.set(routing.schemaName.value)
        CurrentTeamContext.set(routing.teamId.value)
        try {
            return block()
        } finally {
            previousSchema?.let(TenantContext::set) ?: TenantContext.clear()
            previousTeam?.let(CurrentTeamContext::set) ?: CurrentTeamContext.clear()
        }
    }

    override fun current(): TenantRouting? =
        CurrentTeamContext.get()
            ?.takeIf { TenantContext.isSet() }
            ?.let { TenantRouting(TeamId(it), SchemaName(TenantContext.get())) }
}
