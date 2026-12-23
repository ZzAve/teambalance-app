package com.github.zzave.teambalance.api.infrastructure.config

import io.opentelemetry.exporter.otlp.http.trace.OtlpHttpSpanExporter
import io.opentelemetry.sdk.trace.export.SpanExporter
import org.springframework.boot.micrometer.tracing.opentelemetry.autoconfigure.otlp.OtlpTracingProperties
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration

/**
 * Pushes the spans over OTLP/HTTP when `management.opentelemetry.tracing.export.otlp.endpoint` is set.
 *
 * Boot's own exporter is switched off (`management.tracing.export.otlp.enabled: false`). The prod
 * container runs the bean set that `processAot` makes at build time, and Boot decides there whether its
 * exporter exists: without an endpoint at build time it is left out, and with one every container
 * without an endpoint fails to start. This bean always exists and reads the endpoint at startup.
 */
@Configuration
class OtlpTracesExportConfiguration {

    @Bean
    fun otlpTracesExporter(properties: OtlpTracingProperties): SpanExporter {
        val endpoint = properties.endpoint ?: return SpanExporter.composite()
        return OtlpHttpSpanExporter.builder()
            .setEndpoint(endpoint)
            .setTimeout(properties.timeout)
            .setConnectTimeout(properties.connectTimeout)
            .setCompression(properties.compression.name.lowercase())
            .apply { properties.headers.forEach(::addHeader) }
            .build()
    }
}
