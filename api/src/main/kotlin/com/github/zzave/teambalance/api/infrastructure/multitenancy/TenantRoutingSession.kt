package com.github.zzave.teambalance.api.infrastructure.multitenancy

import com.github.zzave.teambalance.api.domain.model.SchemaName
import com.github.zzave.teambalance.api.domain.model.TeamId
import com.github.zzave.teambalance.api.domain.model.TenantRouting
import jakarta.servlet.http.HttpSession
import java.util.UUID

internal object TenantRoutingSession {
    const val TENANT_SCHEMA = "tenantSchema"
    const val TENANT_TEAM_ID = "tenantTeamId"

    fun read(session: HttpSession?): TenantRouting? {
        val schema = session?.getAttribute(TENANT_SCHEMA) as? String
        val teamId = session?.getAttribute(TENANT_TEAM_ID) as? String
        return if (schema != null && teamId != null) {
            TenantRouting(teamId = TeamId(UUID.fromString(teamId)), schemaName = SchemaName(schema))
        } else {
            null
        }
    }

    fun write(session: HttpSession?, routing: TenantRouting) {
        session?.setAttribute(TENANT_SCHEMA, routing.schemaName.value)
        session?.setAttribute(TENANT_TEAM_ID, routing.teamId.value.toString())
    }

    fun clear(session: HttpSession?) {
        session?.removeAttribute(TENANT_SCHEMA)
        session?.removeAttribute(TENANT_TEAM_ID)
    }
}
