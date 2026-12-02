package com.github.zzave.teambalance.api.infrastructure.config

import com.github.zzave.teambalance.api.application.AuthorizationService
import com.github.zzave.teambalance.api.application.CalendarFeedService
import com.github.zzave.teambalance.api.application.CalendarLinkService
import com.github.zzave.teambalance.api.application.CalendarLinkTokens
import com.github.zzave.teambalance.api.application.TokenCipher
import com.github.zzave.teambalance.api.domain.port.AttendanceRepository
import com.github.zzave.teambalance.api.domain.port.CalendarLinkRepository
import com.github.zzave.teambalance.api.domain.port.EventRepository
import com.github.zzave.teambalance.api.domain.port.EventTypeRepository
import com.github.zzave.teambalance.api.domain.port.TeamMemberRepository
import com.github.zzave.teambalance.api.domain.port.TeamRepository
import org.springframework.beans.factory.annotation.Value
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration
import java.time.Clock

@Configuration
class CalendarLinkCompositionRoot {

    @Bean
    fun calendarLinkTokens(
        @Value("\${teambalance.calendar-link.token-salt}") tokenSalt: String,
        @Value("\${teambalance.calendar-link.token-encryption-key}") tokenEncryptionKey: String,
    ) = CalendarLinkTokens(
        salt = tokenSalt,
        cipher = TokenCipher.fromBase64Key(tokenEncryptionKey, "teambalance.calendar-link.token-encryption-key"),
    )

    @Bean
    fun calendarLinkService(
        calendarLinkRepository: CalendarLinkRepository,
        teamRepository: TeamRepository,
        eventTypeRepository: EventTypeRepository,
        authorizationService: AuthorizationService,
        calendarLinkTokens: CalendarLinkTokens,
        clock: Clock,
        @Value("\${teambalance.api-base-url}") apiBaseUrl: String,
    ) = CalendarLinkService(
        calendarLinkRepository = calendarLinkRepository,
        teamRepository = teamRepository,
        eventTypeRepository = eventTypeRepository,
        authorizationService = authorizationService,
        tokens = calendarLinkTokens,
        clock = clock,
        apiBaseUrl = apiBaseUrl.trimEnd('/'),
    )

    @Bean
    fun calendarFeedService(
        teamRepository: TeamRepository,
        teamMemberRepository: TeamMemberRepository,
        calendarLinkRepository: CalendarLinkRepository,
        eventRepository: EventRepository,
        attendanceRepository: AttendanceRepository,
        calendarLinkTokens: CalendarLinkTokens,
        clock: Clock,
    ) = CalendarFeedService(
        teamRepository = teamRepository,
        teamMemberRepository = teamMemberRepository,
        calendarLinkRepository = calendarLinkRepository,
        eventRepository = eventRepository,
        attendanceRepository = attendanceRepository,
        tokens = calendarLinkTokens,
        clock = clock,
    )
}
