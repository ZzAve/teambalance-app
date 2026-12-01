package com.github.zzave.teambalance.api.infrastructure.config

import io.kotest.core.spec.style.FunSpec
import io.kotest.matchers.maps.shouldBeEmpty
import org.springframework.web.cors.CorsConfiguration
import org.springframework.web.servlet.config.annotation.CorsRegistry

/** Exposes the mappings a [WebConfig] registers. */
private class RecordingCorsRegistry : CorsRegistry() {
    fun mappings(): Map<String, CorsConfiguration> = corsConfigurations
}

private fun mappingsFor(origins: List<String>) = RecordingCorsRegistry().also { WebConfig(origins).addCorsMappings(it) }.mappings()

class WebConfigTest : FunSpec({

    // dev, test and e2e: the SPA is same-origin, so nothing may be allowed cross-origin.
    test("with no origins configured, no CORS mapping is registered") {
        mappingsFor(emptyList()).shouldBeEmpty()
    }

    test("blank origins count as none") {
        mappingsFor(listOf("", " ")).shouldBeEmpty()
    }
})
