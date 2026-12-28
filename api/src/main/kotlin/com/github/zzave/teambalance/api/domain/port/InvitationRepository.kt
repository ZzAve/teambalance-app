package com.github.zzave.teambalance.api.domain.port

import com.github.zzave.teambalance.api.domain.model.Invitation
import com.github.zzave.teambalance.api.domain.model.MemberId
import com.github.zzave.teambalance.api.domain.model.Role
import com.github.zzave.teambalance.api.domain.model.TeamId
import com.github.zzave.teambalance.api.domain.model.TokenHash
import java.time.Instant
import java.util.UUID

@Suppress("TooManyFunctions")
interface InvitationRepository {
    fun save(invitation: Invitation): Invitation
    fun findByTokenHash(tokenHash: TokenHash): Invitation?

    /**
     * The invitation by its own id, regardless of expiry or consumption — expiry is the caller's check,
     * exactly as it is on [findByTokenHash].
     *
     * The id-shaped read exists because a sign-in requested from an Invite Link remembers the
     * invitation rather than the token (#342): the plaintext never reaches the magic-link record, so
     * accept-on-verification cannot go back through the hash.
     */
    fun findById(invitationId: UUID): Invitation?

    /**
     * The team's current shareable (USER) invite link, or null if it has none. At most one is active at
     * a time — the invariant [InvitationRepository] callers maintain by minting through
     * `InvitationService.generateInviteLink` (idempotent) or [rotate] (expire-and-replace). Scoped to
     * [Role.USER] so a live ADMIN handover link is never mistaken for the shareable one, and never
     * re-shown by the admin's "current link" read.
     */
    fun findActiveByTeam(teamId: TeamId, now: Instant): Invitation?

    /**
     * The team's current unspent ADMIN handover link, or null if it has none — active at [now],
     * [Role.ADMIN], and not yet consumed. Backs the idempotent mint of the handover link, so a team
     * holds at most one live ADMIN credential at a time (ADR-0024 §5).
     */
    fun findActiveAdminByTeam(teamId: TeamId, now: Instant): Invitation?

    /**
     * Marks the invitation [invitationId] consumed as of [now], but only if it was still unspent and unexpired —
     * `UPDATE … SET consumed_at = :now WHERE id = :id AND consumed_at IS NULL AND expires_at > :now`. Returns
     * true iff one row changed, so a second accept of a single-use ADMIN link (or a lost race) gets false and
     * joins nobody, and a link revoked after it was read stays unusable. Consume-first ordering makes the
     * failure mode fail-safe: at most one caller ever passes.
     */
    fun consume(invitationId: UUID, now: Instant): Boolean

    /**
     * [consume], and then [grant], in ONE transaction: when [grant] throws, the link stays unspent. False, without
     * running [grant], when there was nothing to consume.
     */
    fun consumeAndGrant(invitationId: UUID, now: Instant, grant: () -> Unit): Boolean

    /**
     * Marks the team's active (unexpired) links **of [role]** as expired as of [now]. Scoped by role so
     * revoking the shareable USER link never collaterally kills a live single-use ADMIN handover link,
     * and vice-versa — they are independent credentials (ADR-0024 §5), each revoked on its own path.
     */
    fun expireActive(teamId: TeamId, role: Role, now: Instant)

    /**
     * Expires the team's active invitations **of [replacement]'s role** and mints [replacement] in
     * their place, as ONE unit: if the mint fails the expiry is rolled back, so a team is never left
     * without a usable link. The role scoping keeps a USER rotate off the ADMIN handover link (and
     * vice-versa) — the replacement's role decides which link is being reissued.
     */
    fun rotate(teamId: TeamId, replacement: Invitation, now: Instant): Invitation

    /** The Member's unexpired and unspent Claim Link, or null. */
    fun findActiveClaimByMember(memberId: MemberId, now: Instant): Invitation?

    /**
     * Expires the Member's live Claim Links and mints [replacement] as ONE unit. Concurrent calls for one Member run
     * one after another, so it never leaves two live links.
     */
    fun rotateClaim(memberId: MemberId, replacement: Invitation, now: Instant): Invitation

    /** Revokes the Member's live Claim Links. */
    fun expireClaims(memberId: MemberId, now: Instant)
}
