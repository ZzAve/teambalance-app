package com.github.zzave.teambalance.api.infrastructure.config

import org.springframework.beans.factory.annotation.Value
import org.springframework.context.annotation.Configuration
import org.springframework.web.servlet.config.annotation.CorsRegistry
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer

@Configuration
class WebConfig(
    @Value("\${teambalance.cors.allowed-origins:}") allowedOrigins: List<String>,
) : WebMvcConfigurer {

    private val allowedOrigins = allowedOrigins.filter { it.isNotBlank() }

    override fun addCorsMappings(registry: CorsRegistry) {
        if (allowedOrigins.isEmpty()) return
        listOf("/api/**", "/webauthn/**", "/login/webauthn").forEach {
            registry.addMapping(it)
                .allowedOrigins(*allowedOrigins.toTypedArray())
                .allowedMethods("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS")
                .allowedHeaders("*")
                .allowCredentials(true)
        }
    }
}
