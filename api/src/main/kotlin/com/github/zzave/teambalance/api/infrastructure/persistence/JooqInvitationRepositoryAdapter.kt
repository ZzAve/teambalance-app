package com.github.zzave.teambalance.api.infrastructure.persistence

import com.github.zzave.teambalance.api.domain.model.EncryptedToken
import com.github.zzave.teambalance.api.domain.model.Invitation
import com.github.zzave.teambalance.api.domain.model.MemberId
import com.github.zzave.teambalance.api.domain.model.Role
import com.github.zzave.teambalance.api.domain.model.TeamId
import com.github.zzave.teambalance.api.domain.model.TokenHash
import com.github.zzave.teambalance.api.domain.model.UserId
import com.github.zzave.teambalance.api.domain.port.InvitationRepository
import com.github.zzave.teambalance.api.infrastructure.persistence.jooq.public_.Tables.INVITATIONS
import com.github.zzave.teambalance.api.infrastructure.persistence.jooq.public_.Tables.TEAM_MEMBERS
import com.github.zzave.teambalance.api.infrastructure.persistence.jooq.public_.tables.records.InvitationsRecord
import org.jooq.DSLContext
import org.springframework.stereotype.Repository
import org.springframework.transaction.annotation.Transactional
import java.time.Instant
import java.time.ZoneOffset
import java.util.UUID

// One adapter for one port: splitting it would be artificial.
@Suppress("TooManyFunctions")
@Repository
class JooqInvitationRepositoryAdapter(
    private val dsl: DSLContext,
) : InvitationRepository {

    override fun save(invitation: Invitation): Invitation = insert(invitation)

    override fun findByTokenHash(tokenHash: TokenHash): Invitation? =
        dsl.selectFrom(INVITATIONS).where(INVITATIONS.TOKEN.eq(tokenHash.value)).fetchOne()?.toInvitation()

    override fun findById(invitationId: UUID): Invitation? =
        dsl.selectFrom(INVITATIONS).where(INVITATIONS.ID.eq(invitationId)).fetchOne()?.toInvitation()

    override fun findActiveByTeam(teamId: TeamId, now: Instant): Invitation? =
        dsl.selectFrom(INVITATIONS)
            .where(INVITATIONS.TEAM_ID.eq(teamId.value))
            .and(INVITATIONS.ROLE.eq(Role.USER.toDbValue()))
            .and(INVITATIONS.MEMBER_ID.isNull)
            .and(INVITATIONS.EXPIRES_AT.gt(now.atOffset(ZoneOffset.UTC)))
            .limit(1)
            .fetchOne()
            ?.toInvitation()

    override fun findActiveAdminByTeam(teamId: TeamId, now: Instant): Invitation? =
        dsl.selectFrom(INVITATIONS)
            .where(INVITATIONS.TEAM_ID.eq(teamId.value))
            .and(INVITATIONS.ROLE.eq(Role.ADMIN.toDbValue()))
            .and(INVITATIONS.CONSUMED_AT.isNull)
            .and(INVITATIONS.EXPIRES_AT.gt(now.atOffset(ZoneOffset.UTC)))
            .limit(1)
            .fetchOne()
            ?.toInvitation()

    // Conditional single-use consume: stamps consumed_at only while still unspent and unexpired, so exactly
    // one accept of an ADMIN handover link can win, and a revoke between read and consume wins over the accept.
    override fun consume(invitationId: UUID, now: Instant): Boolean =
        dsl.update(INVITATIONS)
            .set(INVITATIONS.CONSUMED_AT, now.atOffset(ZoneOffset.UTC))
            .where(INVITATIONS.ID.eq(invitationId))
            .and(INVITATIONS.CONSUMED_AT.isNull)
            .and(INVITATIONS.EXPIRES_AT.gt(now.atOffset(ZoneOffset.UTC)))
            .execute() == 1

    @Transactional
    override fun consumeAndGrant(invitationId: UUID, now: Instant, grant: () -> Unit): Boolean {
        val consumed = consume(invitationId, now)
        if (consumed) grant()
        return consumed
    }

    override fun expireActive(teamId: TeamId, role: Role, now: Instant) {
        expireActiveByRole(teamId, role, now)
    }

    @Transactional
    override fun rotate(teamId: TeamId, replacement: Invitation, now: Instant): Invitation {
        expireActiveByRole(teamId, replacement.role, now)
        return insert(replacement)
    }

    override fun findActiveClaimByMember(memberId: MemberId, now: Instant): Invitation? =
        dsl.selectFrom(INVITATIONS)
            .where(INVITATIONS.MEMBER_ID.eq(memberId.value))
            .and(INVITATIONS.CONSUMED_AT.isNull)
            .and(INVITATIONS.EXPIRES_AT.gt(now.atOffset(ZoneOffset.UTC)))
            .limit(1)
            .fetchOne()
            ?.toInvitation()

    // The row lock serialises two mints for one Member: the second expires what the first inserted.
    @Transactional
    override fun rotateClaim(memberId: MemberId, replacement: Invitation, now: Instant): Invitation {
        dsl.select(TEAM_MEMBERS.ID).from(TEAM_MEMBERS).where(TEAM_MEMBERS.ID.eq(memberId.value)).forUpdate().fetch()
        expireClaims(memberId, now)
        return insert(replacement)
    }

    override fun expireClaims(memberId: MemberId, now: Instant) {
        val cutoff = now.atOffset(ZoneOffset.UTC)
        dsl.update(INVITATIONS)
            .set(INVITATIONS.EXPIRES_AT, cutoff)
            .where(INVITATIONS.MEMBER_ID.eq(memberId.value))
            .and(INVITATIONS.EXPIRES_AT.gt(cutoff))
            .execute()
    }

    // Scoped by role, so a USER rotate leaves a live ADMIN handover link untouched and vice versa: the two
    // are independent credentials (ADR-0024 §5), each rotated/revoked on its own path.
    private fun expireActiveByRole(teamId: TeamId, role: Role, now: Instant) {
        val cutoff = now.atOffset(ZoneOffset.UTC)
        dsl.update(INVITATIONS)
            .set(INVITATIONS.EXPIRES_AT, cutoff)
            .where(INVITATIONS.TEAM_ID.eq(teamId.value))
            .and(INVITATIONS.ROLE.eq(role.toDbValue()))
            .and(INVITATIONS.MEMBER_ID.isNull)
            .and(INVITATIONS.EXPIRES_AT.gt(cutoff))
            .execute()
    }

    private fun insert(invitation: Invitation): Invitation {
        dsl.insertInto(INVITATIONS).set(invitation.toRecord()).execute()
        return invitation
    }
}

private fun Invitation.toRecord() = InvitationsRecord().also {
    it.id = id
    it.teamId = teamId.value
    it.token = tokenHash.value
    it.tokenEncrypted = encryptedToken?.value
    it.role = role.toDbValue()
    it.consumedAt = consumedAt?.atOffset(ZoneOffset.UTC)
    it.createdBy = createdBy.value
    it.expiresAt = expiresAt.atOffset(ZoneOffset.UTC)
    it.createdAt = createdAt.atOffset(ZoneOffset.UTC)
    it.memberId = memberId?.value
}

private fun InvitationsRecord.toInvitation() = Invitation(
    id = id,
    teamId = TeamId(teamId),
    role = role.toRole(),
    consumedAt = consumedAt?.toInstant(),
    tokenHash = TokenHash(token),
    encryptedToken = tokenEncrypted?.let(::EncryptedToken),
    createdBy = UserId(createdBy),
    expiresAt = expiresAt.toInstant(),
    createdAt = createdAt.toInstant(),
    memberId = memberId?.let(::MemberId),
)
