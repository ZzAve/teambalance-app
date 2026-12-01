package com.github.zzave.teambalance.api.infrastructure.multitenancy

import com.github.zzave.teambalance.api.application.ActAsResolution
import com.github.zzave.teambalance.api.application.ActAsService
import com.github.zzave.teambalance.api.application.ActiveTeamService
import com.github.zzave.teambalance.api.domain.model.TenantRouting
import com.github.zzave.teambalance.api.domain.model.UserId
import com.github.zzave.teambalance.api.domain.port.CurrentUserGateway
import jakarta.servlet.FilterChain
import jakarta.servlet.http.HttpServletRequest
import jakarta.servlet.http.HttpServletResponse
import jakarta.servlet.http.HttpSession
import org.springframework.stereotype.Component
import org.springframework.web.filter.OncePerRequestFilter

@Component
class SessionTenantContextFilter(
    private val activeTeamService: ActiveTeamService,
    private val actAsService: ActAsService,
    private val currentUserGateway: CurrentUserGateway,
) : OncePerRequestFilter() {

    override fun doFilterInternal(
        request: HttpServletRequest,
        response: HttpServletResponse,
        filterChain: FilterChain,
    ) {
        currentUserGateway.getCurrentUserId()?.let { userId ->
            resolveRouting(request, userId)?.let { routing ->
                TenantContext.set(routing.schemaName.value)
                CurrentTeamContext.set(routing.teamId.value)
            }
        }
        try {
            filterChain.doFilter(request, response)
        } finally {
            TenantContext.clear()
            CurrentTeamContext.clear()
            ActAsContext.clear()
        }
    }

    /**
     * The session is read off the request rather than through [TenantRoutingGatewayAdapter]'s port
     * because this filter runs long before Spring binds the request-scoped proxy that adapter needs.
     */
    private fun resolveRouting(request: HttpServletRequest, userId: UserId): TenantRouting? {
        val session = request.getSession(false)
        return when (val actAs = actAsService.resolve(userId)) {
            is ActAsResolution.Active -> {
                ActAsContext.set(actAs.actAs)
                actAs.routing
            }
            is ActAsResolution.Lapsed -> {
                ActAsContext.markLapsed(actAs.actAs)
                TenantRoutingSession.clear(session)
                null
            }
            ActAsResolution.None -> memoized(session, userId)
        }
    }

    private fun memoized(session: HttpSession?, userId: UserId): TenantRouting? =
        TenantRoutingSession.read(session) ?: activeTeamService.resolveLanding(userId)
}
