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
     * Act-as is asked first, and its answer is final — including when it is "the box ran out".
     *
     * That ordering is the whole expiry mechanism. A lapsed grant therefore also clears the memo
     * and resolves to *no tenant* — fail-safe, because a Platform Admin is structurally teamless
     * (ADR-0024 §3) and `TenantContext` routes no-tenant to a schema that intentionally does not exist.
     *
     * A hit is not re-verified against `team_members`, so a Member removed mid-session keeps tenant
     * reads until their session ends. Per-action authorization still runs every request.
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
            // The exit cleared its own session's memo, not this one, which can still name the team.
            ActAsResolution.Exited -> {
                TenantRoutingSession.clear(session)
                null
            }
            ActAsResolution.None -> memoized(session, userId)
        }
    }

    /**
     * Does not pin a memo for a session that has none. A write from here commits at the end of the
     * request, so one that resolved before a concurrent switch committed after it and put the previous
     * Team back (#469). Only sign-in and a switch pin it; a session without one follows
     * `last_active_team` on every request. (The one thing this filter does write is clearing the memo
     * when an act-as grant has lapsed or was exited mid-request.)
     */
    private fun memoized(session: HttpSession?, userId: UserId): TenantRouting? =
        TenantRoutingSession.read(session) ?: activeTeamService.resolveLanding(userId)
}
