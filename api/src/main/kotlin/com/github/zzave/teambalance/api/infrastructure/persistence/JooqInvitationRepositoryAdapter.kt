package com.github.zzave.teambalance.api.infrastructure.persistence

import com.github.zzave.teambalance.api.domain.model.EncryptedToken
import com.github.zzave.teambalance.api.domain.model.Invitation
import com.github.zzave.teambalance.api.domain.model.Role
import com.github.zzave.teambalance.api.domain.model.TeamId
import com.github.zzave.teambalance.api.domain.model.TokenHash
import com.github.zzave.teambalance.api.domain.model.UserId
import com.github.zzave.teambalance.api.domain.port.InvitationRepository
import com.github.zzave.teambalance.api.infrastructure.persistence.jooq.public_.Tables.INVITATIONS
import com.github.zzave.teambalance.api.infrastructure.persistence.jooq.public_.tables.records.InvitationsRecord
import org.jooq.DSLContext
import org.springframework.stereotype.Repository
import org.springframework.transaction.annotation.Transactional
import java.time.Instant
import java.time.ZoneOffset
import java.util.UUID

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

    override fun expireActive(teamId: TeamId, role: Role, now: Instant) {
        expireActiveByRole(teamId, role, now)
    }

    @Transactional
    override fun rotate(teamId: TeamId, replacement: Invitation, now: Instant): Invitation {
        expireActiveByRole(teamId, replacement.role, now)
        return insert(replacement)
    }

    // Scoped by role, so a USER rotate leaves a live ADMIN handover link untouched and vice versa: the two
    // are independent credentials (ADR-0024 §5), each rotated/revoked on its own path.
    private fun expireActiveByRole(teamId: TeamId, role: Role, now: Instant) {
        val cutoff = now.atOffset(ZoneOffset.UTC)
        dsl.update(INVITATIONS)
            .set(INVITATIONS.EXPIRES_AT, cutoff)
            .where(INVITATIONS.TEAM_ID.eq(teamId.value))
            .and(INVITATIONS.ROLE.eq(role.toDbValue()))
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
)
