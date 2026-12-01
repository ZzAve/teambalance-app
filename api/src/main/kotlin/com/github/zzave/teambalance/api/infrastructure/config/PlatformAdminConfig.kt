package com.github.zzave.teambalance.api.infrastructure.config

import com.github.zzave.teambalance.api.domain.model.PlatformAdminAllowlist
import org.springframework.beans.factory.annotation.Value
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration

@Configuration
class PlatformAdminConfig {

    @Bean
    fun platformAdminAllowlist(
        @Value("\${teambalance.platform-admins:}") rawEmails: List<String>,
    ) = PlatformAdminAllowlist(rawEmails)
}
