package com.github.zzave.teambalance.api.infrastructure.ratelimit

import org.springframework.boot.context.properties.ConfigurationProperties
import java.time.Duration

@ConfigurationProperties(prefix = "teambalance.rate-limit")
data class RateLimitProperties(
    val enabled: Boolean = true,
    /**
     * Trust the left-most `X-Forwarded-For` entry as the client IP. True in prod, where the API sits
     * behind Scaleway's edge which sets the header; the socket `remoteAddr` there is the platform proxy,
     * not the caller. XFF is caller-spoofable, so per-IP limits are a coarse backstop — the per-user
     * limit on `accept` is the sharper control. Set false anywhere the app is directly internet-facing.
     */
    val trustForwardedFor: Boolean = true,
    val magicLinkRequest: Policy = Policy(capacity = 5, refillPeriod = Duration.ofMinutes(1)),
    val magicLinkVerify: Policy = Policy(capacity = 10, refillPeriod = Duration.ofMinutes(1)),
    val passkeyLogin: Policy = Policy(capacity = 10, refillPeriod = Duration.ofMinutes(1)),
    val invitationAccept: Policy = Policy(capacity = 10, refillPeriod = Duration.ofMinutes(1)),
    val bunqOauthCallback: Policy = Policy(capacity = 10, refillPeriod = Duration.ofMinutes(1)),
    val demoSession: Policy = Policy(capacity = 10, refillPeriod = Duration.ofMinutes(1)),
    val calendarFeed: Policy = Policy(capacity = 30, refillPeriod = Duration.ofHours(1)),
    val calendarFeedPerClient: Policy = Policy(capacity = 600, refillPeriod = Duration.ofHours(1)),
) {
    data class Policy(
        val capacity: Long,
        val refillPeriod: Duration,
    )
}
