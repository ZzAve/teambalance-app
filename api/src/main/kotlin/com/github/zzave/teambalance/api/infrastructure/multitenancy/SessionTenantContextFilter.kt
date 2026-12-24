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

    // Only the API needs a Team; the SPA's files, when served from here, would pay the membership read for nothing.
    override fun shouldNotFilter(request: HttpServletRequest): Boolean =
        !request.requestURI.removePrefix(request.contextPath).startsWith("/api/")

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
     * A memo is verified against `team_members` on every request: an unlinked or removed Account loses the Team's reads
     * at once, as its session cannot be ended from here. It then gets no Team at all, not the landing one: the request
     * was made for the pinned Team.
     *
     * Does not pin a memo for a session that has none. A write from here commits at the end of the
     * request, so one that resolved before a concurrent switch committed after it and put the previous
     * Team back (#469). Only sign-in and a switch pin it; a session without one follows
     * `last_active_team` on every request. (All this filter writes is clearing a memo.)
     */
    private fun memoized(session: HttpSession?, userId: UserId): TenantRouting? {
        val memo = TenantRoutingSession.read(session)
        return when {
            memo == null -> activeTeamService.resolveLanding(userId)
            activeTeamService.stillRouted(userId, memo.teamId) -> memo
            else -> null.also { TenantRoutingSession.clear(session) }
        }
    }
}
