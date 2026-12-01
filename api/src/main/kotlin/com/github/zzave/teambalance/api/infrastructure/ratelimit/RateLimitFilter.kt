package com.github.zzave.teambalance.api.infrastructure.ratelimit

import com.github.zzave.teambalance.api.application.BunqConnectionService
import com.github.zzave.teambalance.api.domain.port.CurrentUserGateway
import jakarta.servlet.FilterChain
import jakarta.servlet.http.HttpServletRequest
import jakarta.servlet.http.HttpServletResponse
import org.springframework.http.HttpHeaders
import org.springframework.http.HttpMethod
import org.springframework.http.HttpStatus
import org.springframework.http.MediaType
import org.springframework.stereotype.Component
import org.springframework.util.AntPathMatcher
import org.springframework.util.StringUtils
import org.springframework.web.filter.OncePerRequestFilter
import org.springframework.web.util.UrlPathHelper
import java.security.MessageDigest
import kotlin.math.ceil

@Component
class RateLimitFilter(
    private val rateLimiter: RateLimiter,
    private val properties: RateLimitProperties,
    private val currentUserGateway: CurrentUserGateway,
) : OncePerRequestFilter() {

    private val pathHelper = UrlPathHelper()
    private val pathMatcher = AntPathMatcher()

    private val sessionlessPostPolicies = mapOf(
        MAGIC_LINK_REQUEST_PATH to ("magic-link-request" to properties.magicLinkRequest),
        MAGIC_LINK_VERIFY_PATH to ("magic-link-verify" to properties.magicLinkVerify),
        PASSKEY_OPTIONS_PATH to ("passkey-login" to properties.passkeyLogin),
        DEMO_SESSION_PATH to ("demo-session" to properties.demoSession),
    )

    private data class Rule(
        val policyName: String,
        val policy: RateLimitProperties.Policy,
        val key: String,
    )

    override fun doFilterInternal(
        request: HttpServletRequest,
        response: HttpServletResponse,
        filterChain: FilterChain,
    ) {
        val rules = if (properties.enabled) resolveRules(request) else emptyList()
        for (rule in rules) {
            val consumption = rateLimiter.tryConsume(rule.policyName, rule.policy, rule.key)
            if (!consumption.allowed) {
                writeTooManyRequests(response, consumption.retryAfterMillis)
                return
            }
        }
        filterChain.doFilter(request, response)
    }

    private fun resolveRules(request: HttpServletRequest): List<Rule> {
        val path = StringUtils.cleanPath(pathHelper.getPathWithinApplication(request))
        val post = request.method == HttpMethod.POST.name()
        // HEAD too: Spring routes it to the feed's @GetMapping handler, so a GET-only rule would leave
        // an unmetered way to reach it (CalendarFeedTenantFilter matches the same pair, for the same
        // reason).
        val get = request.method in FEED_METHODS
        return when {
            post && path in sessionlessPostPolicies -> sessionlessPostPolicies.getValue(path)
                .let { (name, policy) -> listOf(Rule(name, policy, ipKey(request))) }
            post && pathMatcher.match(INVITATION_ACCEPT_PATTERN, path) ->
                listOf(Rule("invitation-accept", properties.invitationAccept, userOrIpKey(request)))
            get && path == BunqConnectionService.CALLBACK_PATH ->
                listOf(Rule("bunq-oauth-callback", properties.bunqOauthCallback, ipKey(request)))
            get && pathMatcher.match(CALENDAR_FEED_PATTERN, path) -> calendarFeedRules(request, path)
            else -> emptyList()
        }
    }

    private fun calendarFeedRules(request: HttpServletRequest, path: String): List<Rule> = listOf(
        Rule("calendar-feed", properties.calendarFeed, "token:${keyHash(path.substringAfterLast('/'))}"),
        Rule("calendar-feed-client", properties.calendarFeedPerClient, ipKey(request)),
    )

    private fun keyHash(value: String): String =
        MessageDigest.getInstance("SHA-256")
            .digest(value.toByteArray())
            .take(KEY_HASH_BYTES)
            .joinToString("") { "%02x".format(it) }

    private fun ipKey(request: HttpServletRequest): String = "ip:${clientIp(request)}"

    private fun userOrIpKey(request: HttpServletRequest): String =
        currentUserGateway.getCurrentUserId()?.let { "user:${it.value}" } ?: ipKey(request)

    private fun clientIp(request: HttpServletRequest): String {
        if (properties.trustForwardedFor) {
            request.getHeader(X_FORWARDED_FOR)
                ?.substringBefore(',')
                ?.trim()
                ?.takeIf { it.isNotEmpty() }
                ?.let { return it }
        }
        return request.remoteAddr ?: "unknown"
    }

    private fun writeTooManyRequests(response: HttpServletResponse, retryAfterMillis: Long) {
        val retryAfterSeconds = ceil(retryAfterMillis / MILLIS_PER_SECOND).toLong().coerceAtLeast(1)
        response.status = HttpStatus.TOO_MANY_REQUESTS.value()
        response.setHeader(HttpHeaders.RETRY_AFTER, retryAfterSeconds.toString())
        response.contentType = MediaType.APPLICATION_JSON_VALUE
        response.characterEncoding = Charsets.UTF_8.name()
        response.writer.write(BODY)
    }

    private companion object {
        const val MAGIC_LINK_REQUEST_PATH = "/api/auth/magic-link/request"
        const val MAGIC_LINK_VERIFY_PATH = "/api/auth/magic-link/verify"
        const val PASSKEY_OPTIONS_PATH = "/webauthn/authenticate/options"
        const val DEMO_SESSION_PATH = "/api/demo/session"

        const val INVITATION_ACCEPT_PATTERN = "/api/invitations/*/accept"

        const val CALENDAR_FEED_PATTERN = "/api/calendar/*/*.ics"
        val FEED_METHODS = setOf(HttpMethod.GET.name(), HttpMethod.HEAD.name())

        const val X_FORWARDED_FOR = "X-Forwarded-For"
        const val KEY_HASH_BYTES = 16
        const val MILLIS_PER_SECOND = 1000.0
        const val BODY = """{"error":"Too many requests. Please slow down and try again shortly.","code":"rate_limited"}"""
    }
}
