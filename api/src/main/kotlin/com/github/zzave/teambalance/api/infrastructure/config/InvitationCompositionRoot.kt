package com.github.zzave.teambalance.api.infrastructure.config

import com.github.zzave.teambalance.api.application.ActiveTeamService
import com.github.zzave.teambalance.api.application.AuthorizationService
import com.github.zzave.teambalance.api.application.DemoProtection
import com.github.zzave.teambalance.api.application.InvitationService
import com.github.zzave.teambalance.api.application.TokenCipher
import com.github.zzave.teambalance.api.domain.port.InvitationRepository
import com.github.zzave.teambalance.api.domain.port.TeamMemberRepository
import com.github.zzave.teambalance.api.domain.port.TeamRepository
import com.github.zzave.teambalance.api.domain.port.TenantScopeGateway
import org.springframework.beans.factory.annotation.Qualifier
import org.springframework.beans.factory.annotation.Value
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration
import java.time.Clock

@Configuration
class InvitationCompositionRoot {

    // A bean of its own so the startup re-encryption of stored links (LinkTokenAadMigration) uses the same key.
    @Bean(INVITATION_TOKEN_CIPHER)
    fun invitationTokenCipher(
        @Value("\${teambalance.invitation.token-encryption-key}") tokenEncryptionKey: String,
    ) = TokenCipher.fromBase64Key(tokenEncryptionKey, "teambalance.invitation.token-encryption-key")

    @Bean
    @Suppress("LongParameterList")
    fun invitationService(
        invitationRepository: InvitationRepository,
        teamMemberRepository: TeamMemberRepository,
        authorizationService: AuthorizationService,
        activeTeamService: ActiveTeamService,
        clock: Clock,
        teamRepository: TeamRepository,
        tenantScopeGateway: TenantScopeGateway,
        @Value("\${teambalance.invitation.token-salt}") tokenSalt: String,
        @Qualifier(INVITATION_TOKEN_CIPHER) tokenCipher: TokenCipher,
        @Value("\${teambalance.demo.enabled:false}") demoEnabled: Boolean,
    ) = InvitationService(
        invitationRepository = invitationRepository,
        teamMemberRepository = teamMemberRepository,
        authorizationService = authorizationService,
        activeTeamService = activeTeamService,
        clock = clock,
        tokenSalt = tokenSalt,
        tokenCipher = tokenCipher,
        teamRepository = teamRepository,
        tenantScopeGateway = tenantScopeGateway,
        demoProtection = DemoProtection.ofDemoTeam().takeIf { demoEnabled },
    )

    companion object {
        const val INVITATION_TOKEN_CIPHER = "invitationTokenCipher"
    }
}
