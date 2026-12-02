package com.github.zzave.teambalance.api.infrastructure.config

import org.springframework.context.ApplicationContextInitializer
import org.springframework.context.ConfigurableApplicationContext
import org.springframework.context.annotation.Import
import org.springframework.test.context.ActiveProfiles
import org.springframework.test.context.ContextConfiguration
import org.springframework.test.context.TestPropertySource

/** Points the app at the receivers of all three telemetry ITs: OTLP metrics, OTLP traces and Bugsink. */
class TelemetryReceivers : ApplicationContextInitializer<ConfigurableApplicationContext> {
    override fun initialize(ctx: ConfigurableApplicationContext) {
        OtlpMetricsExportIT.ReceiverUrl().initialize(ctx)
        OtlpTracesExportIT.ReceiverUrl().initialize(ctx)
        BugsinkErrorReportingIT.ReceiverDsn().initialize(ctx)
    }
}

/**
 * The pure `prod` profile with metrics, traces and error events all pushed to local receivers: one Spring context for
 * OtlpMetricsExportIT, OtlpTracesExportIT and BugsinkErrorReportingIT. Each IT reads only its own receiver and picks
 * its own requests out of it (by route, by trace ID, or by what arrived after its marker), so the others' traffic
 * does not count. Test values only.
 */
@Target(AnnotationTarget.CLASS)
@Retention(AnnotationRetention.RUNTIME)
@ActiveProfiles("prod", inheritProfiles = false)
@ContextConfiguration(initializers = [TelemetryReceivers::class])
// The test-only routes of BugsinkErrorReportingIT and OtlpTracesExportIT; each answers only on its own paths.
@Import(BugsinkErrorReportingIT.FailingRoutes::class, OtlpTracesExportIT.SuspendLoggingRoute::class)
@TestPropertySource(
    properties = [
        "management.otlp.metrics.export.enabled=true",
        "management.otlp.metrics.export.step=1s",
        "SCALEWAY_COCKPIT_METRICS_TOKEN=test-push-token",
        "management.opentelemetry.tracing.export.schedule-delay=100ms",
        "SCALEWAY_COCKPIT_TRACES_TOKEN=test-push-token",
        "SENTRY_ENVIRONMENT=prod",
        "TEAMBALANCE_BUILD_SHA=0123abc",
        "teambalance.invitation.token-salt=prod-smoke-salt",
        "teambalance.invitation.token-encryption-key=dGVhbWJhbGFuY2UtcHJvZC1zbW9rZS1rZXktMzJieXQ=",
        "teambalance.calendar-link.token-salt=prod-smoke-calendar-salt",
        "teambalance.calendar-link.token-encryption-key=cHJvZC1zbW9rZS1jYWxlbmRhci1rZXktMzJieXRlcyE=",
        "teambalance.bunq.token-encryption-key=dGVhbWJhbGFuY2UtcHJvZC1idW5xLXNtb2tlLWtleTE=",
        "teambalance.email.api-key=prod-smoke-key",
        "teambalance.email.project-id=prod-smoke-project",
    ],
)
annotation class ProdWithTelemetryReceivers
