package com.github.zzave.teambalance.api.infrastructure.config

import org.springframework.test.context.ActiveProfiles
import org.springframework.test.context.TestPropertySource

/**
 * The pure `prod` profile with every optional switch on: Bunq connecting (on the production Bunq environment, the
 * only one prod accepts it with) and the startup actuator. ProdProfileSmokeIT is the same profile with every switch
 * off. One shared Spring context for the ITs that assert a switch's "on" side. Test values only.
 */
@Target(AnnotationTarget.CLASS)
@Retention(AnnotationRetention.RUNTIME)
@ActiveProfiles("prod", inheritProfiles = false)
@TestPropertySource(
    properties = [
        "teambalance.invitation.token-salt=prod-smoke-salt",
        "teambalance.invitation.token-encryption-key=dGVhbWJhbGFuY2UtcHJvZC1zbW9rZS1rZXktMzJieXQ=",
        "teambalance.calendar-link.token-salt=prod-smoke-calendar-salt",
        "teambalance.calendar-link.token-encryption-key=cHJvZC1zbW9rZS1jYWxlbmRhci1rZXktMzJieXRlcyE=",
        "teambalance.bunq.token-encryption-key=dGVhbWJhbGFuY2UtcHJvZC1idW5xLXNtb2tlLWtleTE=",
        "teambalance.bunq.environment=production",
        "teambalance.bunq.client-id=prod-smoke-client-id",
        "teambalance.bunq.client-secret=prod-smoke-client-secret",
        "teambalance.bunq.connect-enabled=true",
        "teambalance.startup.actuator.enabled=true",
        "teambalance.email.api-key=prod-smoke-key",
        "teambalance.email.project-id=prod-smoke-project",
        "teambalance.internal.api-key=prod-smoke-internal-key",
        "info.build.sha=smoke-sha",
    ],
)
annotation class ProdWithEverySwitchOn
