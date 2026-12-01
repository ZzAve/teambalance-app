package com.github.zzave.teambalance.api.infrastructure.multitenancy

import com.github.zzave.teambalance.api.domain.model.Slug
import com.github.zzave.teambalance.api.domain.port.TeamRepository
import jakarta.servlet.FilterChain
import jakarta.servlet.http.HttpServletRequest
import jakarta.servlet.http.HttpServletResponse
import org.springframework.http.HttpMethod
import org.springframework.stereotype.Component
import org.springframework.util.AntPathMatcher
import org.springframework.util.StringUtils
import org.springframework.web.filter.OncePerRequestFilter
import org.springframework.web.util.UrlPathHelper

@Component
class CalendarFeedTenantFilter(
    private val teamRepository: TeamRepository,
) : OncePerRequestFilter() {

    private val pathHelper = UrlPathHelper()
    private val pathMatcher = AntPathMatcher()

    override fun doFilterInternal(
        request: HttpServletRequest,
        response: HttpServletResponse,
        filterChain: FilterChain,
    ) {
        val bound = slugOf(request)?.let(::bind) == true
        try {
            filterChain.doFilter(request, response)
        } finally {
            if (bound) {
                TenantContext.clear()
                CurrentTeamContext.clear()
            }
        }
    }

    private fun bind(slug: Slug): Boolean =
        teamRepository.findBySlug(slug)
            ?.let { teamRepository.findTenantRoutingUnchecked(it.id) }
            ?.also {
                TenantContext.set(it.schemaName.value)
                CurrentTeamContext.set(it.teamId.value)
            } != null

    /**
     * Single `*` per segment, so the slug is exactly one segment and cannot walk out of the pattern.
     *
     * HEAD as well as GET, and that is not a nicety: Spring routes a HEAD request to the `@GetMapping`
     * handler, so a filter that matched GET alone would let HEAD reach the controller with no tenant
     * bound — a query against `__no_tenant__`, which is a 500 rather than the 404 every other refusal
     * gives, and (with a session cookie present) a token matched against the caller's own team instead
     * of the slug's. Calendar clients do send HEAD.
     */
    private fun slugOf(request: HttpServletRequest): Slug? =
        request.takeIf { it.method in FEED_METHODS }
            ?.let { StringUtils.cleanPath(pathHelper.getPathWithinApplication(it)) }
            ?.takeIf { pathMatcher.match(FEED_PATTERN, it) }
            ?.let { pathMatcher.extractUriTemplateVariables(FEED_TEMPLATE, it)["teamSlug"] }
            ?.takeIf { it.isNotBlank() }
            ?.let(::Slug)

    private companion object {
        val FEED_METHODS = setOf(HttpMethod.GET.name(), HttpMethod.HEAD.name())

        const val FEED_PATTERN = "/api/calendar/*/*.ics"
        const val FEED_TEMPLATE = "/api/calendar/{teamSlug}/{token}.ics"
    }
}
