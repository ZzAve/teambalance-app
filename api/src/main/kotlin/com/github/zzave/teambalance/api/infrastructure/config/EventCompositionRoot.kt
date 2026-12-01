package com.github.zzave.teambalance.api.infrastructure.config

import com.github.zzave.teambalance.api.application.AuthorizationService
import com.github.zzave.teambalance.api.application.EventService
import com.github.zzave.teambalance.api.application.EventTypeService
import com.github.zzave.teambalance.api.domain.port.EventRepository
import com.github.zzave.teambalance.api.domain.port.EventTypeRepository
import com.github.zzave.teambalance.api.domain.port.PositionRepository
import com.github.zzave.teambalance.api.domain.port.SeasonRepository
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration
import java.time.Clock

@Configuration
class EventCompositionRoot {

    @Bean
    fun eventService(
        eventRepository: EventRepository,
        eventTypeRepository: EventTypeRepository,
        seasonRepository: SeasonRepository,
        positionRepository: PositionRepository,
        authorizationService: AuthorizationService,
        clock: Clock,
    ) = EventService(
        eventRepository = eventRepository,
        eventTypeRepository = eventTypeRepository,
        seasonRepository = seasonRepository,
        positionRepository = positionRepository,
        authorizationService = authorizationService,
        clock = clock,
    )

    @Bean
    fun eventTypeService(
        eventTypeRepository: EventTypeRepository,
        positionRepository: PositionRepository,
        authorizationService: AuthorizationService,
    ) = EventTypeService(
        eventTypeRepository = eventTypeRepository,
        positionRepository = positionRepository,
        authorizationService = authorizationService,
    )
}
