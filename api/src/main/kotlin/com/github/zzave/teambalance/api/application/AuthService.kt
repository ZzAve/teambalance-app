package com.github.zzave.teambalance.api.application

import com.github.zzave.teambalance.api.domain.model.DisplayName
import com.github.zzave.teambalance.api.domain.model.Email
import com.github.zzave.teambalance.api.domain.model.Language
import com.github.zzave.teambalance.api.domain.model.MagicLinkToken
import com.github.zzave.teambalance.api.domain.model.Role
import com.github.zzave.teambalance.api.domain.model.TeamId
import com.github.zzave.teambalance.api.domain.model.TeamSummary
import com.github.zzave.teambalance.api.domain.model.TokenHash
import com.github.zzave.teambalance.api.domain.model.User
import com.github.zzave.teambalance.api.domain.model.UserId
import com.github.zzave.teambalance.api.domain.port.AuthSessionGateway
import com.github.zzave.teambalance.api.domain.port.EmailGateway
import com.github.zzave.teambalance.api.domain.port.MagicLinkTokenRepository
import com.github.zzave.teambalance.api.domain.port.PlatformAdminGateway
import com.github.zzave.teambalance.api.domain.port.TeamMemberRepository
import com.github.zzave.teambalance.api.domain.port.UserRepository
import java.security.SecureRandom
import java.time.Clock
import java.time.Duration
import java.time.Instant
import java.util.Base64
import java.util.UUID

/** What a pending Invite Link became on the sign-in that carried it (#342). */
enum class InviteOutcome { JOINED, UNAVAILABLE }

/**
 * A verified magic link: the signed-in user, and what became of the Invite Link the sign-in was
 * requested from. [inviteOutcome] is null for an ordinary login that carried no invite.
 */
data class MagicLinkSignIn(val user: User, val inviteOutcome: InviteOutcome?)

class AuthService(
    private val magicLinkTokenRepository: MagicLinkTokenRepository,
    private val userRepository: UserRepository,
    private val teamMemberRepository: TeamMemberRepository,
    private val activeTeamService: ActiveTeamService,
    private val actAsService: ActAsService,
    private val invitationService: InvitationService,
    private val emailGateway: EmailGateway,
    private val platformAdminGateway: PlatformAdminGateway,
    private val authSessionGateway: AuthSessionGateway,
    private val clock: Clock,
) {
    companion object {
        val TOKEN_TTL: Duration = Duration.ofMinutes(15)
        private const val TOKEN_BYTE_LENGTH = 32
        private val secureRandom = SecureRandom()
    }

    /**
     * Sends a magic link, remembering the Invite Link it was requested from (#342).
     *
     * Returns false, having sent nothing, when [inviteToken] names no live invitation.
     *
     * [language] is the language of the page that asked; the email uses it only when the recipient
     * has stored none (ADR-0043 §4).
     */
    fun requestMagicLink(email: Email, inviteToken: String? = null, language: Language? = null): Boolean {
        val invitationId = if (inviteToken == null) {
            null
        } else {
            invitationService.findPendingInvitation(inviteToken) ?: return false
        }

        val token = generateToken()
        val now = clock.instant()
        magicLinkTokenRepository.save(
            MagicLinkToken(
                id = UUID.randomUUID(),
                tokenHash = hash(token),
                email = email,
                expiresAt = now.plus(TOKEN_TTL),
                usedAt = null,
                createdAt = now,
                invitationId = invitationId,
            ),
        )
        val stored = userRepository.findByEmail(email)?.let { userRepository.findLanguage(it.id) }
        emailGateway.sendMagicLink(email, token, emailLanguage(stored, language))
        return true
    }

    fun findUserById(id: UserId): User? = userRepository.findById(id)

    fun findTeamsFor(userId: UserId): List<TeamSummary> = activeTeamService.teamsOf(userId)

    fun findRoleIn(teamId: TeamId, userId: UserId): Role? = teamMemberRepository.findRole(teamId, userId)

    /**
     * Opens the session and returns the Active Team pinned for it, or null if none resolved.
     */
    fun startSession(userId: UserId): TeamId? {
        authSessionGateway.startSession(userId)
        actAsService.exit(userId)
        return activeTeamService.pinLanding(userId)
    }

    /** The caller behind the current session, or null when unauthenticated — what `/auth/me` answers on. */
    fun currentUser(): User? = authSessionGateway.currentUserId()?.let(::findUserById)

    /** Signs the caller out by dropping their session, leaving any Team they were acting inside. */
    fun endSession() {
        authSessionGateway.currentUserId()?.let(actAsService::exit)
        authSessionGateway.endSession()
    }

    fun isPlatformAdmin(userId: UserId): Boolean = platformAdminGateway.isPlatformAdmin(userId.value)

    /**
     * Verifies a magic link and, when it was requested from an Invite Link, joins the team (#342).
     */
    fun verifyMagicLink(token: String): MagicLinkSignIn? {
        val now = clock.instant()
        val record = magicLinkTokenRepository.findByTokenHash(hash(token))
            ?.takeIf { it.usedAt == null && it.expiresAt.isAfter(now) }
            ?: return null

        return magicLinkTokenRepository.consumeAndResolveUser(
            consumedToken = record.copy(usedAt = now),
            displayName = DisplayName(record.email.value.substringBefore("@")),
        )?.let { user ->
            val outcome = record.invitationId?.let { invitationId ->
                invitationService.acceptPendingInvitation(invitationId, user.id)
                    ?.let { InviteOutcome.JOINED }
                    ?: InviteOutcome.UNAVAILABLE
            }
            MagicLinkSignIn(user = user, inviteOutcome = outcome)
        }
    }

    private fun generateToken(): String {
        val bytes = ByteArray(TOKEN_BYTE_LENGTH)
        secureRandom.nextBytes(bytes)
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes)
    }

    private fun hash(token: String): TokenHash = TokenHash.unsalted(token)
}
