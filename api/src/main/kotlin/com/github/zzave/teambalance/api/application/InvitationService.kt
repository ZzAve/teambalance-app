package com.github.zzave.teambalance.api.application

import com.github.zzave.teambalance.api.application.TokenCipher.Purpose
import com.github.zzave.teambalance.api.domain.exception.MemberNotClaimableException
import com.github.zzave.teambalance.api.domain.exception.AlreadyMemberException
import com.github.zzave.teambalance.api.domain.exception.DemoPersonaProtectedException
import com.github.zzave.teambalance.api.domain.exception.MemberHasAccountException
import com.github.zzave.teambalance.api.domain.model.EncryptedToken
import com.github.zzave.teambalance.api.domain.model.Invitation
import com.github.zzave.teambalance.api.domain.model.InviteToken
import com.github.zzave.teambalance.api.domain.model.MemberId
import com.github.zzave.teambalance.api.domain.model.Role
import com.github.zzave.teambalance.api.domain.model.TeamId
import com.github.zzave.teambalance.api.domain.model.TeamMember
import com.github.zzave.teambalance.api.domain.model.TeamName
import com.github.zzave.teambalance.api.domain.model.TokenHash
import com.github.zzave.teambalance.api.domain.model.UserId
import com.github.zzave.teambalance.api.domain.port.InvitationRepository
import com.github.zzave.teambalance.api.domain.port.TeamMemberRepository
import com.github.zzave.teambalance.api.domain.port.TeamRepository
import com.github.zzave.teambalance.api.domain.port.TenantScopeGateway
import java.security.MessageDigest
import java.security.SecureRandom
import java.time.Clock
import java.time.Duration
import java.time.Instant
import java.util.Base64
import java.util.UUID

data class GeneratedInvitation(val token: InviteToken, val expiresAt: Instant)

/** What a claim link may tell someone who has not signed in. */
data class ClaimPreview(val teamName: TeamName, val member: TeamMember)

/** What accepting an invitation did. [Unavailable] does not say whether the link was unknown, expired or spent. */
sealed interface AcceptOutcome {
    data class Joined(val teamId: TeamId) : AcceptOutcome
    data object Unavailable : AcceptOutcome

    /** A Claim Link, and the Account already has a Member in the team. Nothing is spent. */
    data object AlreadyMember : AcceptOutcome
}

// One cohesive owner of every invite-link operation — generate / current / rotate / revoke for the
// shareable USER link, the single-use ADMIN handover link and the Member Claim Link, plus accept. The link kinds are
// parallels sharing the same mint/reveal/hash machinery, so keeping them in one class is what
// avoids duplicating that machinery; that pushes the method count just over detekt's default.
@Suppress("TooManyFunctions")
class InvitationService(
    private val invitationRepository: InvitationRepository,
    private val teamMemberRepository: TeamMemberRepository,
    private val authorizationService: AuthorizationService,
    private val activeTeamService: ActiveTeamService,
    private val clock: Clock,
    private val tokenSalt: String,
    private val tokenCipher: TokenCipher,
    private val teamRepository: TeamRepository,
    private val tenantScopeGateway: TenantScopeGateway,
    private val demoProtection: DemoProtection? = null,
) {
    companion object {
        // Invite links don't expire on a timer by default in v1 — an admin rotates/expires
        // them explicitly (#38). This TTL is a long-lived backstop, not the invalidation mechanism.
        val INVITE_TTL: Duration = Duration.ofDays(365)
        val CLAIM_TTL: Duration = Duration.ofDays(7)
        private const val TOKEN_BYTE_LENGTH = 32
        private val secureRandom = SecureRandom()
    }

    /**
     * Null also covers a pre-ADR-0025 invitation that carries no ciphertext. V011 expired every one
     * of those, so this is unreachable in practice; treating it as "no link" rather than throwing
     * means a stray hash-only row surfaces to the admin as an offer to generate one, which is the
     * honest answer and the recoverable path.
     */
    fun activeInviteLink(callerId: UserId, teamId: TeamId): GeneratedInvitation? {
        authorizationService.requireAdmin(callerId, teamId)
        return invitationRepository.findActiveByTeam(teamId, clock.instant())?.let(::reveal)
    }

    /**
     * The team's invite link, minting one only if it has none. Idempotent by design: a team has at
     * most one active link, so repeat calls return the same token rather than quietly adding another
     * usable credential (ADR-0025 — the unbounded accumulation this replaces was the security half of
     * the bug). Minting a *replacement* is [rotateInviteLink]'s job.
     */
    fun generateInviteLink(callerId: UserId, teamId: TeamId): GeneratedInvitation {
        authorizationService.requireAdmin(callerId, teamId)
        val now = clock.instant()
        invitationRepository.findActiveByTeam(teamId, now)?.let(::reveal)?.let { return it }

        val token = generateToken()
        invitationRepository.save(mint(token, callerId, teamId, now, Role.USER))
        return GeneratedInvitation(token = token, expiresAt = now.plus(INVITE_TTL))
    }

    /**
     * The single-use, **ADMIN**-granting handover link (ADR-0024 §5) — how a memberless team gets its
     * first Admin. Distinct from [generateInviteLink]: that mints the shareable USER link ("one link,
     * many joiners", ADR-0025), whereas an ADMIN grant with those semantics would hand Admin to
     * everyone the recipient forwards it to, so this link is spent on first accept.
     *
     * Idempotent while unspent: with a live, unconsumed ADMIN link already present it returns that one
     * rather than minting a second, so a team holds at most one live ADMIN credential. Once the previous
     * was accepted (consumed) or expired, this mints a fresh one.
     *
     * The one-live-link property is held here, not in the schema — the same service-held invariant
     * ADR-0025 chose for the USER link (a partial unique index can't bite on the time-based
     * active-ness). So two near-simultaneous mints could each pass the find and leave two live ADMIN
     * links. That is an anti-accumulation weakening, **not** a single-use hole: single-use is enforced
     * at accept by the conditional [InvitationRepository.consume], so every link is still spent at most
     * once. The extra-credential window is the accepted ADR-0025 trade-off, and the UI disables the
     * button while the mint is in flight; the operator, not an accident, decides what to hand out.
     */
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

    /** A new Claim Link for one Accountless Member (ADR-0051). It replaces the live one. */
    fun createClaimLink(callerId: UserId, teamId: TeamId, memberId: MemberId): GeneratedInvitation {
        requireClaimAdmin(callerId, teamId, memberId)
        accountlessMember(teamId, memberId) ?: throw MemberHasAccountException(memberId)
        val now = clock.instant()
        val token = generateToken()
        invitationRepository.rotateClaim(memberId, mint(token, callerId, teamId, now, Role.USER, CLAIM_TTL, memberId), now)
        return GeneratedInvitation(token = token, expiresAt = now.plus(CLAIM_TTL))
    }

    fun activeClaimLink(callerId: UserId, teamId: TeamId, memberId: MemberId): GeneratedInvitation? {
        requireClaimAdmin(callerId, teamId, memberId)
        return invitationRepository.findActiveClaimByMember(memberId, clock.instant())?.let(::reveal)
    }

    fun revokeClaimLink(callerId: UserId, teamId: TeamId, memberId: MemberId) {
        requireClaimAdmin(callerId, teamId, memberId)
        invitationRepository.expireClaims(memberId, clock.instant())
    }

    private fun requireClaimAdmin(callerId: UserId, teamId: TeamId, memberId: MemberId) {
        authorizationService.requireAdmin(callerId, teamId)
        authorizationService.requireRealMember(memberId, teamId)
    }

    /**
     * For the claim page, before anyone signs in. Null for every token that is not a live Claim Link for a Member
     * that can still be claimed, with no difference between the reasons.
     */
    fun claimPreview(token: String): ClaimPreview? =
        invitationRepository.findByTokenHash(hashToken(token))
            ?.takeIf { isLive(it) }
            ?.let { invitation ->
                val member = invitation.memberId?.let { accountlessMember(invitation.teamId, it) }
                val team = teamRepository.findById(invitation.teamId)
                if (member == null || team == null) null else ClaimPreview(teamName = team.name, member = member)
            }

    // Routed to the invitation's own team: the caller has no session, or one on another team. The token is the
    // credential, as for the calendar feed.
    private fun accountlessMember(teamId: TeamId, memberId: MemberId): TeamMember? {
        val routing = teamRepository.findTenantRoutingUnchecked(teamId) ?: return null
        return tenantScopeGateway.within(routing) {
            teamMemberRepository.findMembersByIds(teamId, setOf(memberId))[memberId]
        }?.takeIf { it.accountId == null }
    }

    private fun isLive(invitation: Invitation): Boolean =
        invitation.expiresAt.isAfter(clock.instant()) && invitation.consumedAt == null

    /**
     * Unavailable for an unknown or expired token — no distinction, to avoid leaking which it is.
     */
    fun acceptInvitation(token: String, userId: UserId): AcceptOutcome =
        accept(invitationRepository.findByTokenHash(hashToken(token)), userId, refuseProtected = true)

    /**
     * Accepts the invitation a Magic Link was requested from, named by id rather than by token (#342).
     *
     * The plaintext token never reaches the magic-link record — it holds a reference, so that an
     * emailed login link carries no join credential of its own — which is why this path cannot go back
     * through the hash. Same refusal semantics as [acceptInvitation]: unavailable for an invitation that has
     * since expired, been rotated away, or, for a single-use link, already been spent.
     */
    fun acceptPendingInvitation(invitationId: UUID, userId: UserId): AcceptOutcome =
        accept(invitationRepository.findById(invitationId), userId, refuseProtected = false)

    /**
     * The id of the live invitation [token] names, or null when it names none or a Claim Link for a Member that
     * can no longer be claimed — what a magic-link
     * request resolves so a dead link is refused before any email is sent (#342).
     *
     * "Live" has to mean both unexpired **and** unspent. A single-use link that was
     * already accepted is as dead as an expired one, and checking only the expiry sent an email for
     * it, then failed on verification and landed the joiner on `?invite=unavailable` — the round trip
     * this method exists to avoid. [acceptInvitation] already refuses it, via `claim`.
     *
     * Resolution only: nothing is claimed or consumed here. An unspent ADMIN link that is merely
     * requested stays unspent, so the person who actually clicks through is the one who spends it,
     * and a request never burns a link on someone's behalf.
     */
    fun findPendingInvitation(token: String): UUID? =
        invitationRepository.findByTokenHash(hashToken(token))?.takeIf { isLive(it) && isClaimable(it) }?.id

    // True for every Invite Link that claims no Member.
    private fun isClaimable(invitation: Invitation): Boolean =
        invitation.memberId?.let { accountlessMember(invitation.teamId, it) != null } ?: true

    // A demo persona never takes an ADMIN link, which would change its role (ADR-0043). The check follows the
    // expiry and spent checks, so an unknown, expired or spent link is still unavailable, and precedes the claim, so a
    // refused persona leaves the single-use link unspent. By token the persona gets a 403; from a magic link the sign-in
    // goes on with the invitation unavailable.
    private fun accept(invitation: Invitation?, userId: UserId, refuseProtected: Boolean): AcceptOutcome {
        val live = invitation?.takeIf { isLive(it) }
        val claimedMember = live?.memberId
        return when {
            live == null -> AcceptOutcome.Unavailable
            claimedMember != null -> acceptClaim(live, claimedMember, userId)
            // consume reads the clock again: a revoke that landed after the live check must still stop it.
            !mayTake(live, userId, refuseProtected) || !claim(live, clock.instant()) -> AcceptOutcome.Unavailable
            else -> {
                teamMemberRepository.addMember(live.teamId, userId, live.role)
                joined(userId, live.teamId)
            }
        }
    }

    // Everything that can be refused is refused before the link is spent, and spending it and linking the Account
    // are one unit: an accept that does not end in a link leaves the link unspent.
    private fun acceptClaim(invitation: Invitation, memberId: MemberId, userId: UserId): AcceptOutcome {
        val teamId = invitation.teamId
        return when {
            teamMemberRepository.findMemberId(teamId, userId) != null -> alreadyMember(userId, teamId)
            accountlessMember(teamId, memberId) == null -> AcceptOutcome.Unavailable
            else -> redeemClaim(invitation, memberId, userId)
        }
    }

    private fun redeemClaim(invitation: Invitation, memberId: MemberId, userId: UserId): AcceptOutcome {
        val teamId = invitation.teamId
        return try {
            val spent = invitationRepository.consumeAndGrant(invitation.id, clock.instant()) {
                teamMemberRepository.linkAccount(teamId, memberId, userId)
            }
            if (spent) joined(userId, teamId) else AcceptOutcome.Unavailable
        } catch (_: AlreadyMemberException) {
            alreadyMember(userId, teamId)
        } catch (_: MemberNotClaimableException) {
            AcceptOutcome.Unavailable
        }
    }

    // The Team is made active as for a join, so the caller lands on the Team the link was for.
    private fun alreadyMember(userId: UserId, teamId: TeamId): AcceptOutcome {
        activeTeamService.activate(userId, teamId)
        return AcceptOutcome.AlreadyMember
    }

    private fun joined(userId: UserId, teamId: TeamId): AcceptOutcome {
        activeTeamService.activate(userId, teamId)
        return AcceptOutcome.Joined(teamId)
    }

    private fun mayTake(invitation: Invitation, userId: UserId, refuse: Boolean): Boolean {
        if (invitation.role != Role.ADMIN || demoProtection?.protects(invitation.teamId, userId) != true) return true
        if (refuse) throw DemoPersonaProtectedException()
        return false
    }

    /**
     * Claims the invitation for the caller who is about to accept it, returning whether it may proceed.
     *
     * A single-use link (ADMIN handover) is consumed conditionally *before* it grants anything (ADR-0024 §5), so
     * at most one accept ever passes: consume-first is the fail-safe order — a lost race or an
     * already-spent link returns false and joins nobody, rather than risking two people from one link.
     * A USER link is reusable, always claimable, and never consumed.
     */
    private fun claim(invitation: Invitation, now: Instant): Boolean =
        invitation.role != Role.ADMIN || invitationRepository.consume(invitation.id, now)

    fun expireActiveInvitations(callerId: UserId, teamId: TeamId) {
        authorizationService.requireAdmin(callerId, teamId)
        invitationRepository.expireActive(teamId, Role.USER, Instant.now(clock))
    }

    /**
     * Invalidates the team's active invite link(s) and mints a fresh one in its place. Atomic: a
     * failure to mint rolls the expire back rather than leaving the team with no usable link. That
     * guarantee lives in [InvitationRepository.rotate] — the expire and the mint are handed over as a
     * single port call, so this service states the intent without naming a transaction.
     */
    fun rotateInviteLink(callerId: UserId, teamId: TeamId): GeneratedInvitation {
        authorizationService.requireAdmin(callerId, teamId)
        val now = clock.instant()
        val token = generateToken()
        invitationRepository.rotate(teamId, mint(token, callerId, teamId, now, Role.USER), now)
        return GeneratedInvitation(token = token, expiresAt = now.plus(INVITE_TTL))
    }

    private fun mint(
        token: InviteToken,
        callerId: UserId,
        teamId: TeamId,
        now: Instant,
        role: Role,
        ttl: Duration = INVITE_TTL,
        memberId: MemberId? = null,
    ) = Invitation(
        id = UUID.randomUUID(),
        teamId = teamId,
        role = role,
        consumedAt = null,
        tokenHash = hashToken(token.value),
        encryptedToken = tokenCipher.encrypt(token.value, TokenCipher.aadOf(teamId, Purpose.INVITE_LINK)),
        createdBy = callerId,
        expiresAt = now.plus(ttl),
        createdAt = now,
        memberId = memberId,
    )

    /**
     * The stored form back to something shareable; null for a hash-only pre-ADR-0025 row. Throws when the
     * ciphertext does not open for this team, rather than returning null: [generateInviteLink] would read null as
     * "no link" and mint a second live one beside it (issue #465).
     */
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

    /**
     * Salted SHA-256, hex-encoded. Still the token's identity for lookup: [acceptInvitation] hashes
     * the presented token this way and matches on the stored digest, so a joiner's token never causes
     * a decryption. ADR-0025 added an encrypted copy beside it for the admin read path; it did not
     * change what accept matches on.
     */
    private fun hashToken(token: String): TokenHash =
        TokenHash(
            MessageDigest.getInstance("SHA-256")
                .digest((tokenSalt + token).toByteArray())
                .joinToString("") { "%02x".format(it) },
        )
}
