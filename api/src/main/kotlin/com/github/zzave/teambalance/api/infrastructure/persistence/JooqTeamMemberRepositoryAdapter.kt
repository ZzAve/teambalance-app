package com.github.zzave.teambalance.api.infrastructure.persistence

import com.github.zzave.teambalance.api.domain.model.DisplayName
import com.github.zzave.teambalance.api.domain.model.PhotoVersion
import com.github.zzave.teambalance.api.domain.model.PositionId
import com.github.zzave.teambalance.api.domain.model.PositionLabel
import com.github.zzave.teambalance.api.domain.model.Role
import com.github.zzave.teambalance.api.domain.model.SchemaName
import com.github.zzave.teambalance.api.domain.model.ShirtNumber
import com.github.zzave.teambalance.api.domain.model.TeamId
import com.github.zzave.teambalance.api.domain.model.TeamMember
import com.github.zzave.teambalance.api.domain.model.TenantRouting
import com.github.zzave.teambalance.api.domain.model.UserId
import com.github.zzave.teambalance.api.domain.port.TeamMemberRepository
import com.github.zzave.teambalance.api.infrastructure.persistence.jooq.default_schema.Tables.MEMBER_PAYMENT_ALIASES
import com.github.zzave.teambalance.api.infrastructure.persistence.jooq.default_schema.Tables.MEMBER_PHOTOS
import com.github.zzave.teambalance.api.infrastructure.persistence.jooq.default_schema.Tables.MEMBER_PROFILES
import com.github.zzave.teambalance.api.infrastructure.persistence.jooq.default_schema.Tables.POSITIONS
import com.github.zzave.teambalance.api.infrastructure.persistence.jooq.public_.Tables.TEAMS
import com.github.zzave.teambalance.api.infrastructure.persistence.jooq.public_.Tables.TEAM_MEMBERS
import com.github.zzave.teambalance.api.infrastructure.persistence.jooq.public_.Tables.USERS
import org.jooq.Condition
import org.jooq.DSLContext
import org.jooq.Record
import org.jooq.impl.DSL
import org.jooq.impl.DSL.excluded
import org.springframework.stereotype.Repository
import org.springframework.transaction.annotation.Transactional
import java.time.Instant
import java.time.ZoneOffset
import java.util.UUID

@Suppress("TooManyFunctions")
@Repository
class JooqTeamMemberRepositoryAdapter(
    private val dsl: DSLContext,
) : TeamMemberRepository {
    override fun findByTeamId(teamId: TeamId): List<TeamMember> =
        memberSummaries(TEAM_MEMBERS.TEAM_ID.eq(teamId.value))

    override fun findDisplayName(userId: UserId): DisplayName? =
        dsl.select(TENANT_OR_PLATFORM_NAME)
            .from(USERS)
            .leftJoin(MEMBER_PROFILES).on(MEMBER_PROFILES.USER_ID.eq(USERS.ID))
            .where(USERS.ID.eq(userId.value))
            .fetchOne(TENANT_OR_PLATFORM_NAME)
            ?.let(::DisplayName)

    override fun findMembersByUserIds(teamId: TeamId, userIds: Set<UserId>): Map<UserId, TeamMember> {
        if (userIds.isEmpty()) return emptyMap()
        return memberSummaries(
            TEAM_MEMBERS.TEAM_ID.eq(teamId.value).and(TEAM_MEMBERS.USER_ID.`in`(userIds.map { it.value })),
        ).associateBy { it.userId }
    }

    private fun memberSummaries(condition: Condition): List<TeamMember> =
        dsl.select(
            TEAM_MEMBERS.USER_ID,
            TENANT_OR_PLATFORM_NAME,
            MEMBER_PROFILES.POSITION_ID,
            POSITIONS.LABEL,
            MEMBER_PROFILES.SHIRT_NUMBER,
            MEMBER_PHOTOS.VERSION,
            TEAM_MEMBERS.ROLE,
            ONBOARDED,
        )
            .from(TEAM_MEMBERS)
            .join(USERS).on(USERS.ID.eq(TEAM_MEMBERS.USER_ID))
            .leftJoin(MEMBER_PROFILES).on(MEMBER_PROFILES.USER_ID.eq(TEAM_MEMBERS.USER_ID))
            .leftJoin(POSITIONS).on(POSITIONS.ID.eq(MEMBER_PROFILES.POSITION_ID))
            .leftJoin(MEMBER_PHOTOS).on(MEMBER_PHOTOS.USER_ID.eq(TEAM_MEMBERS.USER_ID))
            .where(condition)
            .and(TEAM_MEMBERS.ACTIVE.isTrue)
            .fetch { it.toTeamMember() }

    private fun Record.toTeamMember() = TeamMember(
        userId = UserId(this[TEAM_MEMBERS.USER_ID]),
        displayName = DisplayName(this[TENANT_OR_PLATFORM_NAME]),
        permission = this[TEAM_MEMBERS.ROLE].toRole(),
        positionId = this[MEMBER_PROFILES.POSITION_ID]?.let(::PositionId),
        position = this[POSITIONS.LABEL]?.let(::PositionLabel),
        onboarded = this[ONBOARDED],
        shirtNumber = this[MEMBER_PROFILES.SHIRT_NUMBER]?.let { ShirtNumber(it.toInt()) },
        photoVersion = this[MEMBER_PHOTOS.VERSION]?.let(::PhotoVersion),
    )

    override fun findRole(teamId: TeamId, userId: UserId): Role? =
        activeRoleName(teamId, userId)?.toRole()

    private fun activeRoleName(teamId: TeamId, userId: UserId): String? =
        dsl.select(TEAM_MEMBERS.ROLE)
            .from(TEAM_MEMBERS)
            .where(TEAM_MEMBERS.TEAM_ID.eq(teamId.value))
            .and(TEAM_MEMBERS.USER_ID.eq(userId.value))
            .and(TEAM_MEMBERS.ACTIVE.isTrue)
            .fetchOne(TEAM_MEMBERS.ROLE)

    override fun findTenantRouting(teamId: TeamId, userId: UserId): TenantRouting? =
        routings(TEAM_MEMBERS.USER_ID.eq(userId.value).and(TEAM_MEMBERS.TEAM_ID.eq(teamId.value)), limit = 1)
            .singleOrNull()

    override fun findSoleTenantRouting(userId: UserId): TenantRouting? =
        routings(TEAM_MEMBERS.USER_ID.eq(userId.value), limit = 2).singleOrNull()

    private fun routings(condition: Condition, limit: Int): List<TenantRouting> =
        dsl.select(TEAM_MEMBERS.TEAM_ID, TEAMS.SCHEMA_NAME)
            .from(TEAM_MEMBERS)
            .join(TEAMS).on(TEAMS.ID.eq(TEAM_MEMBERS.TEAM_ID))
            .where(condition)
            .and(TEAM_MEMBERS.ACTIVE.isTrue)
            .limit(limit)
            .fetch { TenantRouting(teamId = TeamId(it[TEAM_MEMBERS.TEAM_ID]), schemaName = SchemaName(it[TEAMS.SCHEMA_NAME])) }

    override fun updateRole(teamId: TeamId, userId: UserId, role: Role) {
        setRole(teamId, userId, role)
    }

    @Transactional
    override fun deactivate(teamId: TeamId, userId: UserId) {
        dsl.update(TEAM_MEMBERS)
            .set(TEAM_MEMBERS.ACTIVE, false)
            .where(TEAM_MEMBERS.TEAM_ID.eq(teamId.value))
            .and(TEAM_MEMBERS.USER_ID.eq(userId.value))
            .execute()
        dsl.update(MEMBER_PROFILES)
            .setNull(MEMBER_PROFILES.SHIRT_NUMBER)
            .where(MEMBER_PROFILES.USER_ID.eq(userId.value))
            .execute()
        dsl.deleteFrom(MEMBER_PHOTOS).where(MEMBER_PHOTOS.USER_ID.eq(userId.value)).execute()
        dsl.deleteFrom(MEMBER_PAYMENT_ALIASES).where(MEMBER_PAYMENT_ALIASES.USER_ID.eq(userId.value)).execute()
    }

    @Transactional
    override fun assignPosition(teamId: TeamId, userId: UserId, positionId: PositionId?) {
        val shirtNumber = dsl.select(MEMBER_PROFILES.SHIRT_NUMBER)
            .from(MEMBER_PROFILES)
            .where(MEMBER_PROFILES.USER_ID.eq(userId.value))
            .fetchOne(MEMBER_PROFILES.SHIRT_NUMBER)
        writeProfile(userId, displayName = null, positionId = positionId, shirtNumber = shirtNumber?.let { ShirtNumber(it.toInt()) })
    }

    private fun writeProfile(
        userId: UserId,
        displayName: DisplayName?,
        positionId: PositionId?,
        shirtNumber: ShirtNumber?,
    ) {
        val name = displayName?.value ?: profileName(userId) ?: platformName(userId) ?: ""
        dsl.insertInto(MEMBER_PROFILES)
            .set(MEMBER_PROFILES.USER_ID, userId.value)
            .set(MEMBER_PROFILES.DISPLAY_NAME, name)
            .set(MEMBER_PROFILES.POSITION_ID, positionId?.value)
            .set(MEMBER_PROFILES.SHIRT_NUMBER, shirtNumber?.value?.toShort())
            .onConflict(MEMBER_PROFILES.USER_ID)
            .doUpdate()
            .set(MEMBER_PROFILES.DISPLAY_NAME, excluded(MEMBER_PROFILES.DISPLAY_NAME))
            .set(MEMBER_PROFILES.POSITION_ID, excluded(MEMBER_PROFILES.POSITION_ID))
            .set(MEMBER_PROFILES.SHIRT_NUMBER, excluded(MEMBER_PROFILES.SHIRT_NUMBER))
            .execute()
    }

    private fun profileName(userId: UserId): String? =
        dsl.select(MEMBER_PROFILES.DISPLAY_NAME)
            .from(MEMBER_PROFILES)
            .where(MEMBER_PROFILES.USER_ID.eq(userId.value))
            .fetchOne(MEMBER_PROFILES.DISPLAY_NAME)

    private fun platformName(userId: UserId): String? =
        dsl.select(USERS.DISPLAY_NAME).from(USERS).where(USERS.ID.eq(userId.value)).fetchOne(USERS.DISPLAY_NAME)

    @Transactional
    override fun applyMemberEdit(
        teamId: TeamId,
        userId: UserId,
        displayName: DisplayName,
        role: Role,
        positionId: PositionId?,
        shirtNumber: ShirtNumber?,
        markOnboardedAt: Instant?,
    ) {
        setRole(teamId, userId, role)
        writeProfile(userId, displayName = displayName, positionId = positionId, shirtNumber = shirtNumber)
        if (markOnboardedAt != null) {
            markOnboarded(teamId, userId, markOnboardedAt)
        }
    }

    override fun markOnboarded(teamId: TeamId, userId: UserId, at: Instant) {
        dsl.update(TEAM_MEMBERS)
            .set(TEAM_MEMBERS.ONBOARDED_AT, at.atOffset(ZoneOffset.UTC))
            .where(TEAM_MEMBERS.TEAM_ID.eq(teamId.value))
            .and(TEAM_MEMBERS.USER_ID.eq(userId.value))
            .and(TEAM_MEMBERS.ACTIVE.isTrue)
            .execute()
    }

    override fun countAdmins(teamId: TeamId): Int =
        dsl.fetchCount(
            TEAM_MEMBERS,
            TEAM_MEMBERS.TEAM_ID.eq(teamId.value).and(TEAM_MEMBERS.ROLE.eq(Role.ADMIN.toDbValue())).and(TEAM_MEMBERS.ACTIVE.isTrue),
        )

    override fun countByPosition(teamId: TeamId, positionId: PositionId): Int =
        dsl.fetchCount(
            dsl.selectOne()
                .from(TEAM_MEMBERS)
                .join(MEMBER_PROFILES).on(MEMBER_PROFILES.USER_ID.eq(TEAM_MEMBERS.USER_ID))
                .where(MEMBER_PROFILES.POSITION_ID.eq(positionId.value))
                .and(TEAM_MEMBERS.TEAM_ID.eq(teamId.value))
                .and(TEAM_MEMBERS.ACTIVE.isTrue),
        )

    override fun addMember(teamId: TeamId, userId: UserId, role: Role) {
        dsl.insertInto(TEAM_MEMBERS)
            .set(TEAM_MEMBERS.ID, UUID.randomUUID())
            .set(TEAM_MEMBERS.TEAM_ID, teamId.value)
            .set(TEAM_MEMBERS.USER_ID, userId.value)
            .set(TEAM_MEMBERS.ROLE, role.toDbValue())
            .onConflict(TEAM_MEMBERS.TEAM_ID, TEAM_MEMBERS.USER_ID)
            .doUpdate()
            .set(TEAM_MEMBERS.ACTIVE, true)
            .set(
                TEAM_MEMBERS.ROLE,
                DSL.case_()
                    .`when`(TEAM_MEMBERS.ACTIVE.isFalse, excluded(TEAM_MEMBERS.ROLE))
                    .`when`(excluded(TEAM_MEMBERS.ROLE).eq(Role.ADMIN.toDbValue()), Role.ADMIN.toDbValue())
                    .else_(TEAM_MEMBERS.ROLE),
            )
            .execute()
    }

    private fun setRole(teamId: TeamId, userId: UserId, role: Role) {
        dsl.update(TEAM_MEMBERS)
            .set(TEAM_MEMBERS.ROLE, role.toDbValue())
            .where(TEAM_MEMBERS.TEAM_ID.eq(teamId.value))
            .and(TEAM_MEMBERS.USER_ID.eq(userId.value))
            .and(TEAM_MEMBERS.ACTIVE.isTrue)
            .execute()
    }

    private companion object {
        val TENANT_OR_PLATFORM_NAME = DSL.coalesce(MEMBER_PROFILES.DISPLAY_NAME, USERS.DISPLAY_NAME)
        val ONBOARDED = DSL.field(TEAM_MEMBERS.ONBOARDED_AT.isNotNull)
    }
}
