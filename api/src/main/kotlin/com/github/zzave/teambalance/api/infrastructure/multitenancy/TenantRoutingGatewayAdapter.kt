package com.github.zzave.teambalance.api.infrastructure.multitenancy

import com.github.zzave.teambalance.api.domain.model.TenantRouting
import com.github.zzave.teambalance.api.domain.port.TenantRoutingGateway
import jakarta.servlet.http.HttpServletRequest
import org.springframework.stereotype.Component

@Component
class TenantRoutingGatewayAdapter(
    private val request: HttpServletRequest,
) : TenantRoutingGateway {

    override fun pinRouting(routing: TenantRouting) = TenantRoutingSession.write(request.session, routing)

    override fun clearRouting() = TenantRoutingSession.clear(request.getSession(false))
}
