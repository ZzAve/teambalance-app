package com.github.zzave.teambalance.api.infrastructure.config

import com.github.zzave.teambalance.api.application.AuthorizationService
import com.github.zzave.teambalance.api.application.SeasonService
import com.github.zzave.teambalance.api.domain.port.SeasonRepository
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration

@Configuration
class SeasonCompositionRoot {

    @Bean
    fun seasonService(
        seasonRepository: SeasonRepository,
        authorizationService: AuthorizationService,
    ) = SeasonService(
        seasonRepository = seasonRepository,
        authorizationService = authorizationService,
    )
}
