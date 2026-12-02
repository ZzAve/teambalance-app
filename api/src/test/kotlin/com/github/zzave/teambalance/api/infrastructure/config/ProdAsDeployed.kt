package com.github.zzave.teambalance.api.infrastructure.config

import org.springframework.test.context.ActiveProfiles
import org.springframework.test.context.TestPropertySource

/**
 * The pure `prod` profile as prod runs it: the production Bunq environment with connecting on. Every other optional
 * switch is at its default (the startup actuator off). ProdProfileRealBunqIT covers the rollout step before
 * connecting is switched on, ProdProfileWithoutBunqIT the rollback with no Bunq environment. Test values only.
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
        "teambalance.email.api-key=prod-smoke-key",
        "teambalance.email.project-id=prod-smoke-project",
        "teambalance.internal.api-key=prod-smoke-internal-key",
        "info.build.sha=smoke-sha",
    ],
)
annotation class ProdAsDeployed
