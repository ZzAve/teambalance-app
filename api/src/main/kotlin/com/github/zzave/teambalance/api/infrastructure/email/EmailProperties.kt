package com.github.zzave.teambalance.api.infrastructure.email

import org.springframework.boot.context.properties.ConfigurationProperties
import org.springframework.context.annotation.Profile

@Profile("prod")
@ConfigurationProperties(prefix = "teambalance.email")
data class EmailProperties(
    val fromName: String,
    val fromAddress: String,
    val apiKey: String,
    val projectId: String,
    val region: String,
    val send: Boolean = true,
)
