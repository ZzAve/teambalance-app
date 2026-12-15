package com.github.zzave.teambalance.api.infrastructure.config

import com.github.zzave.teambalance.api.TeamBalanceIT
import io.kotest.matchers.maps.shouldBeEmpty
import io.micrometer.registry.otlp.OtlpMeterRegistry
import io.opentelemetry.exporter.otlp.http.trace.OtlpHttpSpanExporter
import io.sentry.IScopes
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.context.ApplicationContext

class OtlpMetricsExportDisabledIT : TeamBalanceIT() {

    @Autowired
    lateinit var context: ApplicationContext

    init {
        test("no OTLP meter registry exists unless the export is switched on") {
            context.getBeansOfType(OtlpMeterRegistry::class.java).shouldBeEmpty()
        }

        test("no OTLP span exporter exists unless a traces endpoint is set") {
            context.getBeansOfType(OtlpHttpSpanExporter::class.java).shouldBeEmpty()
        }

        test("outside the prod profile the error tracking SDK is not set up at all") {
            context.getBeansOfType(IScopes::class.java).shouldBeEmpty()
        }
    }
}
