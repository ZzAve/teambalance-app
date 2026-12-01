package com.github.zzave.teambalance.api.application

import com.github.zzave.teambalance.api.application.TokenCipher.Purpose
import com.github.zzave.teambalance.api.domain.exception.DemoPersonaProtectedException
import com.github.zzave.teambalance.api.domain.model.EncryptedToken
import com.github.zzave.teambalance.api.domain.model.Invitation
import com.github.zzave.teambalance.api.domain.model.InviteToken
import com.github.zzave.teambalance.api.domain.model.Role
import com.github.zzave.teambalance.api.domain.model.TeamId
import com.github.zzave.teambalance.api.domain.model.TokenHash
import com.github.zzave.teambalance.api.domain.model.UserId
import com.github.zzave.teambalance.api.domain.port.InvitationRepository
import com.github.zzave.teambalance.api.domain.port.TeamMemberRepository
import java.security.MessageDigest
import java.security.SecureRandom
import java.time.Clock
import java.time.Duration
import java.time.Instant
import java.util.Base64
import java.util.UUID

data class GeneratedInvitation(val token: InviteToken, val expiresAt: Instant)

@Suppress("TooManyFunctions")
class InvitationService(
    private val invitationRepository: InvitationRepository,
    private val teamMemberRepository: TeamMemberRepository,
    private val authorizationService: AuthorizationService,
    private val activeTeamService: ActiveTeamService,
    private val clock: Clock,
    private val tokenSalt: String,
    private val tokenCipher: TokenCipher,
    private val demoProtection: DemoProtection? = null,
) {
    companion object {
        val INVITE_TTL: Duration = Duration.ofDays(365)
        private const val TOKEN_BYTE_LENGTH = 32
        private val secureRandom = SecureRandom()
    }

    fun activeInviteLink(callerId: UserId, teamId: TeamId): GeneratedInvitation? {
        authorizationService.requireAdmin(callerId, teamId)
        return invitationRepository.findActiveByTeam(teamId, clock.instant())?.let(::reveal)
    }

    fun generateInviteLink(callerId: UserId, teamId: TeamId): GeneratedInvitation {
        authorizationService.requireAdmin(callerId, teamId)
        val now = clock.instant()
        invitationRepository.findActiveByTeam(teamId, now)?.let(::reveal)?.let { return it }

        val token = generateToken()
        invitationRepository.save(mint(token, callerId, teamId, now, Role.USER))
        return GeneratedInvitation(token = token, expiresAt = now.plus(INVITE_TTL))
    }

    fun generateAdminInviteLink(callerId: UserId, teamId: TeamId): GeneratedInvitation {
        authorizationService.requireAdmin(callerId, teamId)
        val now = clock.instant()
        invitationRepository.findActiveAdminByTeam(teamId, now)?.let(::reveal)?.let { return it }

        val token = generateToken()
        invitationRepository.save(mint(token, callerId, teamId, now, Role.ADMIN))
        return GeneratedInvitation(token = token, expiresAt = now.plus(INVITE_TTL))
    }

    fun activeAdminInviteLink(callerId: UserId, teamId: TeamId): GeneratedInvitation? {
        authorizationService.requireAdmin(callerId, teamId)
        return invitationRepository.findActiveAdminByTeam(teamId, clock.instant())?.let(::reveal)
    }

    fun rotateAdminInviteLink(callerId: UserId, teamId: TeamId): GeneratedInvitation {
        authorizationService.requireAdmin(callerId, teamId)
        val now = clock.instant()
        val token = generateToken()
        invitationRepository.rotate(teamId, mint(token, callerId, teamId, now, Role.ADMIN), now)
        return GeneratedInvitation(token = token, expiresAt = now.plus(INVITE_TTL))
    }

    fun expireAdminInviteLinks(callerId: UserId, teamId: TeamId) {
        authorizationService.requireAdmin(callerId, teamId)
        invitationRepository.expireActive(teamId, Role.ADMIN, Instant.now(clock))
    }

    fun acceptInvitation(token: String, userId: UserId): TeamId? =
        accept(invitationRepository.findByTokenHash(hashToken(token)), userId, refuseProtected = true)

    fun acceptPendingInvitation(invitationId: UUID, userId: UserId): TeamId? =
        accept(invitationRepository.findById(invitationId), userId, refuseProtected = false)

    fun findPendingInvitation(token: String): UUID? =
        invitationRepository.findByTokenHash(hashToken(token))
            ?.takeIf { it.expiresAt.isAfter(Instant.now(clock)) }
            ?.takeIf { it.consumedAt == null }
            ?.id

    private fun accept(invitation: Invitation?, userId: UserId, refuseProtected: Boolean): TeamId? {
        val now = Instant.now(clock)
        val claimed = invitation
            ?.takeIf { it.expiresAt.isAfter(now) && it.consumedAt == null }
            ?.takeIf { mayTake(it, userId, refuseProtected) }
            ?.takeIf { claim(it, now) }
            ?: return null

        teamMemberRepository.addMember(claimed.teamId, userId, claimed.role)
        activeTeamService.activate(userId, claimed.teamId)
        return claimed.teamId
    }

    private fun mayTake(invitation: Invitation, userId: UserId, refuse: Boolean): Boolean {
        if (invitation.role != Role.ADMIN || demoProtection?.protects(invitation.teamId, userId) != true) return true
        if (refuse) throw DemoPersonaProtectedException()
        return false
    }

    private fun claim(invitation: Invitation, now: Instant): Boolean =
        invitation.role != Role.ADMIN || invitationRepository.consume(invitation.id, now)

    fun expireActiveInvitations(callerId: UserId, teamId: TeamId) {
        authorizationService.requireAdmin(callerId, teamId)
        invitationRepository.expireActive(teamId, Role.USER, Instant.now(clock))
    }

    fun rotateInviteLink(callerId: UserId, teamId: TeamId): GeneratedInvitation {
        authorizationService.requireAdmin(callerId, teamId)
        val now = clock.instant()
        val token = generateToken()
        invitationRepository.rotate(teamId, mint(token, callerId, teamId, now, Role.USER), now)
        return GeneratedInvitation(token = token, expiresAt = now.plus(INVITE_TTL))
    }

    private fun mint(token: InviteToken, callerId: UserId, teamId: TeamId, now: Instant, role: Role) = Invitation(
        id = UUID.randomUUID(),
        teamId = teamId,
        role = role,
        consumedAt = null,
        tokenHash = hashToken(token.value),
        encryptedToken = tokenCipher.encrypt(token.value, TokenCipher.aadOf(teamId, Purpose.INVITE_LINK)),
        createdBy = callerId,
        expiresAt = now.plus(INVITE_TTL),
        createdAt = now,
    )

    private fun reveal(invitation: Invitation): GeneratedInvitation? =
        invitation.encryptedToken?.let { encrypted: EncryptedToken ->
            val aad = TokenCipher.aadOf(invitation.teamId, Purpose.INVITE_LINK)
            GeneratedInvitation(token = InviteToken(tokenCipher.decrypt(encrypted, aad)), expiresAt = invitation.expiresAt)
        }

    private fun generateToken(): InviteToken {
        val bytes = ByteArray(TOKEN_BYTE_LENGTH)
        secureRandom.nextBytes(bytes)
        return InviteToken(Base64.getUrlEncoder().withoutPadding().encodeToString(bytes))
    }

    private fun hashToken(token: String): TokenHash =
        TokenHash(
            MessageDigest.getInstance("SHA-256")
                .digest((tokenSalt + token).toByteArray())
                .joinToString("") { "%02x".format(it) },
        )
}
