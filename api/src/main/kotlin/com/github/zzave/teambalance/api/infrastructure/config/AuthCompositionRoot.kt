package com.github.zzave.teambalance.api.infrastructure.config

import com.github.zzave.teambalance.api.application.AccountService
import com.github.zzave.teambalance.api.application.ActAsService
import com.github.zzave.teambalance.api.application.ActiveTeamService
import com.github.zzave.teambalance.api.application.AuthService
import com.github.zzave.teambalance.api.application.AuthorizationService
import com.github.zzave.teambalance.api.application.InvitationService
import com.github.zzave.teambalance.api.domain.port.ActAsGateway
import com.github.zzave.teambalance.api.domain.port.ActAsRepository
import com.github.zzave.teambalance.api.domain.port.AuthSessionGateway
import com.github.zzave.teambalance.api.domain.port.EmailGateway
import com.github.zzave.teambalance.api.domain.port.MagicLinkTokenRepository
import com.github.zzave.teambalance.api.domain.port.PasskeyRepository
import com.github.zzave.teambalance.api.domain.port.PlatformAdminGateway
import com.github.zzave.teambalance.api.domain.port.TeamMemberRepository
import com.github.zzave.teambalance.api.domain.port.TeamRepository
import com.github.zzave.teambalance.api.domain.port.TenantRoutingGateway
import com.github.zzave.teambalance.api.domain.port.UserRepository
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration
import java.time.Clock

@Configuration
class AuthCompositionRoot {

    @Bean
    fun activeTeamService(
        teamMemberRepository: TeamMemberRepository,
        teamRepository: TeamRepository,
        userRepository: UserRepository,
        tenantRoutingGateway: TenantRoutingGateway,
    ) = ActiveTeamService(
        teamMemberRepository = teamMemberRepository,
        teamRepository = teamRepository,
        userRepository = userRepository,
        tenantRoutingGateway = tenantRoutingGateway,
    )

    @Bean
    fun authService(
        magicLinkTokenRepository: MagicLinkTokenRepository,
        userRepository: UserRepository,
        teamMemberRepository: TeamMemberRepository,
        activeTeamService: ActiveTeamService,
        actAsService: ActAsService,
        invitationService: InvitationService,
        emailGateway: EmailGateway,
        platformAdminGateway: PlatformAdminGateway,
        authSessionGateway: AuthSessionGateway,
        clock: Clock,
    ) = AuthService(
        magicLinkTokenRepository = magicLinkTokenRepository,
        userRepository = userRepository,
        teamMemberRepository = teamMemberRepository,
        activeTeamService = activeTeamService,
        actAsService = actAsService,
        invitationService = invitationService,
        emailGateway = emailGateway,
        platformAdminGateway = platformAdminGateway,
        authSessionGateway = authSessionGateway,
        clock = clock,
    )

    @Bean
    fun actAsService(
        platformAdminGateway: PlatformAdminGateway,
        actAsRepository: ActAsRepository,
        actAsGateway: ActAsGateway,
        teamRepository: TeamRepository,
        tenantRoutingGateway: TenantRoutingGateway,
        clock: Clock,
    ) = ActAsService(
        platformAdminGateway = platformAdminGateway,
        actAsRepository = actAsRepository,
        actAsGateway = actAsGateway,
        teamRepository = teamRepository,
        tenantRoutingGateway = tenantRoutingGateway,
        clock = clock,
    )

    @Bean
    fun accountService(
        userRepository: UserRepository,
        authSessionGateway: AuthSessionGateway,
        passkeyRepository: PasskeyRepository,
    ) = AccountService(userRepository, authSessionGateway, passkeyRepository)

    @Bean
    fun authorizationService(teamMemberRepository: TeamMemberRepository, actAsGateway: ActAsGateway) =
        AuthorizationService(teamMemberRepository, actAsGateway)
}
