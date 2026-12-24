package com.github.zzave.teambalance.api.infrastructure.config

import com.github.zzave.teambalance.api.application.AuthorizationService
import com.github.zzave.teambalance.api.application.DemoProtection
import com.github.zzave.teambalance.api.application.MemberService
import com.github.zzave.teambalance.api.application.PaymentAliasService
import com.github.zzave.teambalance.api.application.PhotoService
import com.github.zzave.teambalance.api.application.PositionService
import com.github.zzave.teambalance.api.domain.port.CalendarLinkRepository
import com.github.zzave.teambalance.api.domain.port.EventRepository
import com.github.zzave.teambalance.api.domain.port.EventTypeRepository
import com.github.zzave.teambalance.api.domain.port.InvitationRepository
import com.github.zzave.teambalance.api.domain.port.PaymentAliasRepository
import com.github.zzave.teambalance.api.domain.port.PhotoRepository
import com.github.zzave.teambalance.api.domain.port.PositionRepository
import com.github.zzave.teambalance.api.domain.port.TeamMemberRepository
import com.github.zzave.teambalance.api.domain.port.UserRepository
import org.springframework.beans.factory.annotation.Value
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration
import java.time.Clock

@Configuration
class MembershipCompositionRoot {

    @Bean
    fun memberService(
        userRepository: UserRepository,
        teamMemberRepository: TeamMemberRepository,
        positionRepository: PositionRepository,
        authorizationService: AuthorizationService,
        clock: Clock,
        invitationRepository: InvitationRepository,
        calendarLinkRepository: CalendarLinkRepository,
        @Value("\${teambalance.demo.enabled:false}") demoEnabled: Boolean,
    ) = MemberService(
        userRepository = userRepository,
        teamMemberRepository = teamMemberRepository,
        positionRepository = positionRepository,
        authorizationService = authorizationService,
        clock = clock,
        invitationRepository = invitationRepository,
        calendarLinkRepository = calendarLinkRepository,
        demoProtection = DemoProtection.ofDemoTeam().takeIf { demoEnabled },
    )

    @Bean
    fun positionService(
        positionRepository: PositionRepository,
        eventTypeRepository: EventTypeRepository,
        eventRepository: EventRepository,
        teamMemberRepository: TeamMemberRepository,
        authorizationService: AuthorizationService,
    ) = PositionService(
        positionRepository = positionRepository,
        eventTypeRepository = eventTypeRepository,
        eventRepository = eventRepository,
        teamMemberRepository = teamMemberRepository,
        authorizationService = authorizationService,
    )

    @Bean
    fun paymentAliasService(
        paymentAliasRepository: PaymentAliasRepository,
        authorizationService: AuthorizationService,
    ) = PaymentAliasService(
        paymentAliasRepository = paymentAliasRepository,
        authorizationService = authorizationService,
    )

    @Bean
    fun photoService(
        photoRepository: PhotoRepository,
        authorizationService: AuthorizationService,
    ) = PhotoService(
        photoRepository = photoRepository,
        authorizationService = authorizationService,
    )
}
