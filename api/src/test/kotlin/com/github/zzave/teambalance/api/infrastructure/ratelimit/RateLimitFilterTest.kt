package com.github.zzave.teambalance.api.infrastructure.ratelimit

import com.github.zzave.teambalance.api.infrastructure.identity.UserContext
import com.github.zzave.teambalance.api.infrastructure.identity.UserContextCurrentUserAdapter
import io.kotest.core.spec.style.FunSpec
import io.kotest.matchers.shouldBe
import io.kotest.matchers.string.shouldContain
import org.springframework.mock.web.MockFilterChain
import org.springframework.mock.web.MockHttpServletRequest
import org.springframework.mock.web.MockHttpServletResponse
import java.time.Clock
import java.time.Duration
import java.time.Instant
import java.time.ZoneOffset
import java.util.UUID

private const val REQUEST_PATH = "/api/auth/magic-link/request"
private const val VERIFY_PATH = "/api/auth/magic-link/verify"
private const val ACCEPT_PATH = "/api/invitations/some-token/accept"
private const val BUNQ_CALLBACK_PATH = "/api/bunq/oauth/callback"

private fun props(
    enabled: Boolean = true,
    trustForwardedFor: Boolean = true,
    capacity: Long = 2,
): RateLimitProperties {
    val policy = RateLimitProperties.Policy(capacity, Duration.ofMinutes(1))
    return RateLimitProperties(
        enabled = enabled,
        trustForwardedFor = trustForwardedFor,
        magicLinkRequest = policy,
        magicLinkVerify = policy,
        invitationAccept = policy,
        claimPreview = policy,
        bunqOauthCallback = policy,
    )
}

private fun filter(properties: RateLimitProperties): RateLimitFilter =
    RateLimitFilter(
        RateLimiter(Clock.fixed(Instant.EPOCH, ZoneOffset.UTC)),
        properties,
        UserContextCurrentUserAdapter(),
    )

private fun RateLimitFilter.call(
    method: String = "POST",
    path: String,
    remoteAddr: String = "10.0.0.1",
    forwardedFor: String? = null,
    userId: UUID? = null,
): MockHttpServletResponse {
    val request = MockHttpServletRequest(method, path)
    request.remoteAddr = remoteAddr
    forwardedFor?.let { request.addHeader("X-Forwarded-For", it) }
    val response = MockHttpServletResponse()
    userId?.let { UserContext.set(it) }
    try {
        doFilter(request, response, MockFilterChain())
    } finally {
        UserContext.clear()
    }
    return response
}

class RateLimitFilterTest : FunSpec({

    // Public and keyed on a token from the path, so it is bounded per client (ADR-0051), HEAD included.
    test("throttles the claim preview per client IP, whatever the token") {
        val f = filter(props(capacity = 2))
        f.call(method = "GET", path = "/api/invitations/one/claim-preview").status shouldBe 200
        f.call(method = "HEAD", path = "/api/invitations/two/claim-preview").status shouldBe 200
        f.call(method = "GET", path = "/api/invitations/three/claim-preview").status shouldBe 429
        f.call(method = "GET", path = "/api/invitations/three/claim-preview", forwardedFor = "10.0.0.9").status shouldBe 200
    }

    test("the claim preview has its own allowance, apart from accept") {
        val policy = { capacity: Long -> RateLimitProperties.Policy(capacity, Duration.ofMinutes(1)) }
        val f = filter(props(capacity = 1).copy(claimPreview = policy(2)))
        f.call(path = "/api/invitations/one/accept").status shouldBe 200
        repeat(2) { f.call(method = "GET", path = "/api/invitations/one/claim-preview").status shouldBe 200 }
        f.call(method = "GET", path = "/api/invitations/one/claim-preview").status shouldBe 429
    }

    test("lets an unmatched path straight through") {
        val response = filter(props()).call(path = "/api/events")
        response.status shouldBe 200
    }

    test("does not throttle a non-POST on a throttled path") {
        val f = filter(props(capacity = 1))
        f.call(method = "GET", path = REQUEST_PATH).status shouldBe 200
        f.call(method = "GET", path = REQUEST_PATH).status shouldBe 200
    }

    test("allows up to capacity then answers 429 with Retry-After and the standard error body") {
        val f = filter(props(capacity = 2))

        f.call(path = REQUEST_PATH, forwardedFor = "203.0.113.1").status shouldBe 200
        f.call(path = REQUEST_PATH, forwardedFor = "203.0.113.1").status shouldBe 200

        val blocked = f.call(path = REQUEST_PATH, forwardedFor = "203.0.113.1")
        blocked.status shouldBe 429
        // capacity 2 / 60s ⇒ one token every 30s, so the next is ~30s out.
        blocked.getHeader("Retry-After") shouldBe "30"
        blocked.contentType shouldContain "application/json"
        blocked.contentAsString shouldContain "\"code\":\"rate_limited\""
    }

    test("the Bunq OAuth callback is a GET throttled per client IP, whatever the state it carries") {
        val f = filter(props(capacity = 1))

        f.call(method = "GET", path = BUNQ_CALLBACK_PATH, forwardedFor = "203.0.113.7").status shouldBe 200
        f.call(method = "GET", path = BUNQ_CALLBACK_PATH, forwardedFor = "203.0.113.7").status shouldBe 429
        f.call(method = "GET", path = BUNQ_CALLBACK_PATH, forwardedFor = "203.0.113.8").status shouldBe 200
    }

    test("magic-link request is keyed per client IP (X-Forwarded-For)") {
        val f = filter(props(capacity = 1))

        f.call(path = REQUEST_PATH, forwardedFor = "203.0.113.1").status shouldBe 200
        f.call(path = REQUEST_PATH, forwardedFor = "203.0.113.1").status shouldBe 429
        f.call(path = REQUEST_PATH, forwardedFor = "203.0.113.9").status shouldBe 200
    }

    test("request and verify buckets are independent for the same IP") {
        val f = filter(props(capacity = 1))

        f.call(path = REQUEST_PATH, forwardedFor = "203.0.113.1").status shouldBe 200
        f.call(path = REQUEST_PATH, forwardedFor = "203.0.113.1").status shouldBe 429
        f.call(path = VERIFY_PATH, forwardedFor = "203.0.113.1").status shouldBe 200
    }

    test("invitation accept is keyed per user, independent of IP") {
        val f = filter(props(capacity = 1))
        val alice = UUID.randomUUID()
        val bob = UUID.randomUUID()

        f.call(path = ACCEPT_PATH, forwardedFor = "203.0.113.1", userId = alice).status shouldBe 200
        f.call(path = ACCEPT_PATH, forwardedFor = "203.0.113.1", userId = alice).status shouldBe 429
        f.call(path = ACCEPT_PATH, forwardedFor = "203.0.113.1", userId = bob).status shouldBe 200
    }

    test("invitation accept falls back to IP when there is no authenticated user") {
        val f = filter(props(capacity = 1))

        f.call(path = ACCEPT_PATH, forwardedFor = "203.0.113.1").status shouldBe 200
        f.call(path = ACCEPT_PATH, forwardedFor = "203.0.113.1").status shouldBe 429
    }

    test("uses remoteAddr when X-Forwarded-For is not trusted") {
        val f = filter(props(trustForwardedFor = false, capacity = 1))

        // XFF is ignored, so both requests key on the same remoteAddr and the second is throttled.
        f.call(path = REQUEST_PATH, remoteAddr = "10.0.0.5", forwardedFor = "203.0.113.1").status shouldBe 200
        f.call(path = REQUEST_PATH, remoteAddr = "10.0.0.5", forwardedFor = "203.0.113.2").status shouldBe 429
    }

    test("disabled filter never throttles") {
        val f = filter(props(enabled = false, capacity = 1))

        f.call(path = REQUEST_PATH, forwardedFor = "203.0.113.1").status shouldBe 200
        f.call(path = REQUEST_PATH, forwardedFor = "203.0.113.1").status shouldBe 200
    }
})
