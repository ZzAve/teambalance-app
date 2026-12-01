package com.github.zzave.teambalance.api.infrastructure.config

import jakarta.servlet.FilterChain
import jakarta.servlet.http.HttpServletRequest
import jakarta.servlet.http.HttpServletResponse
import org.springframework.beans.factory.annotation.Value
import org.springframework.context.annotation.Profile
import org.springframework.core.Ordered
import org.springframework.core.annotation.Order
import org.springframework.stereotype.Component
import org.springframework.util.StringUtils
import org.springframework.web.filter.OncePerRequestFilter
import org.springframework.web.util.UrlPathHelper
import java.security.MessageDigest

/**
 * The match is on the DECODED, NORMALIZED path (the same one the servlet container routes on), not
 * the raw request URI, so equivalent spellings — `//internal`, `/./internal`, a `%2e`-encoded prefix,
 * or `/internal/actuator/health/../metrics` — can't slip past the guard onto an internal handler.
 */
@Component
@Profile("prod")
@Order(Ordered.HIGHEST_PRECEDENCE)
class InternalEndpointGuardFilter(
    @Value("\${teambalance.startup.actuator.enabled:false}") private val startupActuatorEnabled: Boolean,
    @Value("\${teambalance.internal.api-key:}") private val apiKey: String,
) : OncePerRequestFilter() {

    private val urlPathHelper = UrlPathHelper()

    override fun doFilterInternal(
        request: HttpServletRequest,
        response: HttpServletResponse,
        filterChain: FilterChain,
    ) {
        val path = StringUtils.cleanPath(urlPathHelper.getPathWithinApplication(request))
        val isInternal = path == INTERNAL_PREFIX || path.startsWith("$INTERNAL_PREFIX/")
        val normalized = path.removeSuffix("/")
        val isHealth = normalized == HEALTH_PATH
        val isStartupProbe = startupActuatorEnabled && normalized == STARTUP_PATH
        val isAllowed = isHealth || isStartupProbe || hasValidApiKey(request)
        if (isInternal && !isAllowed) {
            response.sendError(HttpServletResponse.SC_FORBIDDEN)
            return
        }
        filterChain.doFilter(request, response)
    }

    private fun hasValidApiKey(request: HttpServletRequest): Boolean {
        val presented = request.getHeader(API_KEY_HEADER)
        return apiKey.isNotEmpty() && presented != null &&
            MessageDigest.isEqual(presented.toByteArray(), apiKey.toByteArray())
    }

    private companion object {
        const val INTERNAL_PREFIX = "/internal"
        const val HEALTH_PATH = "/internal/actuator/health"

        const val STARTUP_PATH = "/internal/actuator/startup"

        const val API_KEY_HEADER = "X-Internal-Api-Key"
    }
}
