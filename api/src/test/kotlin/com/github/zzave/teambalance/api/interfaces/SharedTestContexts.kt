package com.github.zzave.teambalance.api.interfaces

import org.springframework.test.context.TestPropertySource

const val CALENDAR_FEED_CAPACITY = 30
const val CALENDAR_FEED_CLIENT_CAPACITY = 35

/**
 * Production-like (low) rate limits, for the ITs that prove a 429. The shared test profile raises every limit,
 * because its ITs all call from 127.0.0.1. Each IT here calls from its own client IP (`X-Forwarded-For`), so they
 * share this one Spring context without spending each other's allowance.
 */
@Target(AnnotationTarget.CLASS)
@Retention(AnnotationRetention.RUNTIME)
@TestPropertySource(
    properties = [
        "teambalance.rate-limit.magic-link-request.capacity=3",
        "teambalance.rate-limit.passkey-login.capacity=2",
        "teambalance.rate-limit.calendar-feed.capacity=$CALENDAR_FEED_CAPACITY",
        "teambalance.rate-limit.calendar-feed-per-client.capacity=$CALENDAR_FEED_CLIENT_CAPACITY",
    ],
)
annotation class LowRateLimits

/**
 * The demo switch on, with what DemoGuard requires next to it (no email, the fake Bunq), and the guest login at its
 * production limit. Only DemoSessionRateLimitIT calls the guest login, from its own client IPs; the other ITs here
 * sign in with `loginAs`.
 */
@Target(AnnotationTarget.CLASS)
@Retention(AnnotationRetention.RUNTIME)
@TestPropertySource(
    properties = [
        "teambalance.demo.enabled=true",
        "teambalance.email.send=false",
        "teambalance.bunq.environment=fake",
        "teambalance.rate-limit.demo-session.capacity=10",
    ],
)
annotation class DemoSwitchedOn
