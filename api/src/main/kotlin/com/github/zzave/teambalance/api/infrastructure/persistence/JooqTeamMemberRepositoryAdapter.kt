package com.github.zzave.teambalance.api.infrastructure.persistence

import com.github.zzave.teambalance.api.domain.exception.LastAdminException
import com.github.zzave.teambalance.api.domain.exception.AlreadyMemberException
import com.github.zzave.teambalance.api.domain.exception.MemberNotClaimableException
import com.github.zzave.teambalance.api.domain.exception.MemberNotFoundException
import com.github.zzave.teambalance.api.domain.exception.NoAccountException
import com.github.zzave.teambalance.api.domain.model.DisplayName
import com.github.zzave.teambalance.api.domain.model.MemberId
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
import org.slf4j.LoggerFactory
import org.springframework.stereotype.Repository
import org.springframework.transaction.annotation.Transactional
import java.time.Instant
import java.time.ZoneOffset
import java.util.UUID

// Cohesive data-access surface for team_members; the member-management feature grew it past the
// default 11-function limit. Splitting a single adapter/port would be artificial.
@Suppress("TooManyFunctions")
@Repository
class JooqTeamMemberRepositoryAdapter(
    private val dsl: DSLContext,
) : TeamMemberRepository {
    override fun findByTeamId(teamId: TeamId): List<TeamMember> =
        memberSummaries(TEAM_MEMBERS.TEAM_ID.eq(teamId.value))

    // The tenant's name for this member, falling back to the platform one (ADR-0026). The fallback is
    // not decoration: a member seeded outside the backfill has no profile row yet, and answering NULL
    // would blank a name that exists.
    override fun findDisplayName(teamId: TeamId, memberId: MemberId): DisplayName? =
        dsl.select(TENANT_OR_PLATFORM_NAME)
            .from(TEAM_MEMBERS)
            .leftJoin(USERS).on(USERS.ID.eq(TEAM_MEMBERS.USER_ID))
            .leftJoin(MEMBER_PROFILES).on(MEMBER_PROFILES.MEMBER_ID.eq(TEAM_MEMBERS.ID))
            .where(TEAM_MEMBERS.ID.eq(memberId.value))
            .and(TEAM_MEMBERS.TEAM_ID.eq(teamId.value))
            .fetchOne(TENANT_OR_PLATFORM_NAME)
            ?.let(::DisplayName)

    override fun findMembersByIds(teamId: TeamId, memberIds: Set<MemberId>): Map<MemberId, TeamMember> {
        if (memberIds.isEmpty()) return emptyMap()
        return memberSummaries(
            TEAM_MEMBERS.TEAM_ID.eq(teamId.value).and(TEAM_MEMBERS.ID.`in`(memberIds.map { it.value })),
        ).associateBy { it.memberId }
    }

    override fun findFormerMemberIds(teamId: TeamId, memberIds: Set<MemberId>): Set<MemberId> {
        if (memberIds.isEmpty()) return emptySet()
        return dsl.select(TEAM_MEMBERS.ID)
            .from(TEAM_MEMBERS)
            .where(TEAM_MEMBERS.TEAM_ID.eq(teamId.value))
            .and(TEAM_MEMBERS.ID.`in`(memberIds.map { it.value }))
            .and(TEAM_MEMBERS.ACTIVE.isFalse)
            .fetch { MemberId(it[TEAM_MEMBERS.ID]) }
            .toSet()
    }

    // Unqualified tenant joins on purpose (ADR-0026): they resolve against the routed tenant schema, so
    // the summary reports the name and position this member carries *in this team* — which is what
    // multi-team membership (ADR-0023) made a distinction worth drawing.
    private fun memberSummaries(condition: Condition): List<TeamMember> =
        dsl.select(
            TEAM_MEMBERS.ID,
            TEAM_MEMBERS.USER_ID,
            TEAM_MEMBERS.LEGACY_ACCOUNT_ID,
            TENANT_OR_PLATFORM_NAME,
            MEMBER_PROFILES.POSITION_ID,
            POSITIONS.LABEL,
            MEMBER_PROFILES.SHIRT_NUMBER,
            MEMBER_PHOTOS.VERSION,
            TEAM_MEMBERS.ROLE,
            ONBOARDED,
        )
            .from(TEAM_MEMBERS)
            .leftJoin(USERS).on(USERS.ID.eq(TEAM_MEMBERS.USER_ID))
            .leftJoin(MEMBER_PROFILES).on(MEMBER_PROFILES.MEMBER_ID.eq(TEAM_MEMBERS.ID))
            .leftJoin(POSITIONS).on(POSITIONS.ID.eq(MEMBER_PROFILES.POSITION_ID))
            .leftJoin(MEMBER_PHOTOS).on(MEMBER_PHOTOS.MEMBER_ID.eq(TEAM_MEMBERS.ID))
            .where(condition)
            .and(TEAM_MEMBERS.ACTIVE.isTrue)
            .fetch { it.toTeamMember() }

    private fun Record.toTeamMember() = TeamMember(
        memberId = MemberId(this[TEAM_MEMBERS.ID]),
        accountId = this[TEAM_MEMBERS.USER_ID]?.let(::UserId),
        legacyAccountId = this[TEAM_MEMBERS.LEGACY_ACCOUNT_ID]?.let(::UserId),
        displayName = DisplayName(this[TENANT_OR_PLATFORM_NAME] ?: nameless(this[TEAM_MEMBERS.ID])),
        permission = this[TEAM_MEMBERS.ROLE].toRole(),
        positionId = this[MEMBER_PROFILES.POSITION_ID]?.let(::PositionId),
        position = this[POSITIONS.LABEL]?.let(::PositionLabel),
        onboarded = this[ONBOARDED],
        shirtNumber = this[MEMBER_PROFILES.SHIRT_NUMBER]?.let { ShirtNumber(it.toInt()) },
        photoVersion = this[MEMBER_PHOTOS.VERSION]?.let(::PhotoVersion),
    )

    // Every list of Members maps through here, so one row without a name must not fail them all.
    private fun nameless(memberId: UUID): String {
        log.warn("Member {} has no profile name and no Account", memberId)
        return "Unknown member"
    }

    override fun findRole(teamId: TeamId, userId: UserId): Role? =
        activeRoleName(teamId, userId)?.toRole()

    override fun findRoleOfMember(teamId: TeamId, memberId: MemberId): Role? =
        dsl.select(TEAM_MEMBERS.ROLE)
            .from(TEAM_MEMBERS)
            .where(TEAM_MEMBERS.TEAM_ID.eq(teamId.value))
            .and(TEAM_MEMBERS.ID.eq(memberId.value))
            .and(TEAM_MEMBERS.ACTIVE.isTrue)
            .fetchOne(TEAM_MEMBERS.ROLE)
            ?.toRole()

    override fun findMemberId(teamId: TeamId, userId: UserId): MemberId? =
        dsl.select(TEAM_MEMBERS.ID)
            .from(TEAM_MEMBERS)
            .where(TEAM_MEMBERS.TEAM_ID.eq(teamId.value))
            .and(TEAM_MEMBERS.USER_ID.eq(userId.value))
            .and(TEAM_MEMBERS.ACTIVE.isTrue)
            .fetchOne(TEAM_MEMBERS.ID)
            ?.let(::MemberId)

    private fun activeRoleName(teamId: TeamId, userId: UserId): String? =
        dsl.select(TEAM_MEMBERS.ROLE)
            .from(TEAM_MEMBERS)
            .where(TEAM_MEMBERS.TEAM_ID.eq(teamId.value))
            .and(TEAM_MEMBERS.USER_ID.eq(userId.value))
            .and(TEAM_MEMBERS.ACTIVE.isTrue)
            .fetchOne(TEAM_MEMBERS.ROLE)

    // The write schema and the authorized team id come from the same row, so they cannot diverge.
    // The `user_id AND active` predicate IS the membership check.
    override fun findTenantRouting(teamId: TeamId, userId: UserId): TenantRouting? =
        routings(TEAM_MEMBERS.USER_ID.eq(userId.value).and(TEAM_MEMBERS.TEAM_ID.eq(teamId.value)), limit = 1)
            .singleOrNull()

    // Null on 0 rows AND on 2: "several teams" is not a routing, it is a question for the user. Two
    // rows are enough to tell the cases apart, so the query stops there.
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

    override fun updateRole(teamId: TeamId, memberId: MemberId, role: Role) {
        setRole(teamId, memberId, role)
    }

    // Leaving the team frees the Shirt Number and discards the Team Photo (ADR-0038), so a member who
    // re-joins starts without either.
    @Transactional
    override fun deactivate(teamId: TeamId, memberId: MemberId) {
        requireAnotherAdmin(teamId, memberId)
        dsl.update(TEAM_MEMBERS)
            .set(TEAM_MEMBERS.ACTIVE, false)
            .where(TEAM_MEMBERS.TEAM_ID.eq(teamId.value))
            .and(TEAM_MEMBERS.ID.eq(memberId.value))
            .execute()
        dsl.update(MEMBER_PROFILES)
            .setNull(MEMBER_PROFILES.SHIRT_NUMBER)
            .where(MEMBER_PROFILES.MEMBER_ID.eq(memberId.value))
            .execute()
        dsl.deleteFrom(MEMBER_PHOTOS).where(MEMBER_PHOTOS.MEMBER_ID.eq(memberId.value)).execute()
        dsl.deleteFrom(MEMBER_PAYMENT_ALIASES).where(MEMBER_PAYMENT_ALIASES.MEMBER_ID.eq(memberId.value)).execute()
    }

    // Admin rows are locked before the Member's own row, the order demotion and removal take them in.
    @Transactional
    override fun unlinkAccount(teamId: TeamId, memberId: MemberId): UserId? {
        requireAnotherAdmin(teamId, memberId)
        val member = TEAM_MEMBERS.TEAM_ID.eq(teamId.value)
            .and(TEAM_MEMBERS.ID.eq(memberId.value))
            .and(TEAM_MEMBERS.ACTIVE.isTrue)
        // Read before the write: RETURNING would give the new, empty value.
        val account = dsl.select(TEAM_MEMBERS.USER_ID)
            .from(TEAM_MEMBERS)
            .where(member)
            .forUpdate()
            .fetchOne(TEAM_MEMBERS.USER_ID) ?: return null
        // A Member that joined by Invite Link may have no profile, and then only its Account holds its name.
        dsl.insertInto(MEMBER_PROFILES, MEMBER_PROFILES.MEMBER_ID, MEMBER_PROFILES.DISPLAY_NAME)
            .select(
                dsl.select(TEAM_MEMBERS.ID, USERS.DISPLAY_NAME)
                    .from(TEAM_MEMBERS)
                    .join(USERS).on(USERS.ID.eq(TEAM_MEMBERS.USER_ID))
                    .where(member),
            )
            .onConflictDoNothing()
            .execute()
        // Role USER in the same UPDATE: a Member without an Account cannot be Admin (V022).
        dsl.update(TEAM_MEMBERS)
            .setNull(TEAM_MEMBERS.USER_ID)
            .set(TEAM_MEMBERS.ROLE, Role.USER.toDbValue())
            .setNull(TEAM_MEMBERS.ONBOARDED_AT)
            .where(member)
            .execute()
        return UserId(account)
    }

    /**
     * The assignment lives in the tenant's `member_profiles` (ADR-0026), so it is scoped by the
     * routed schema and [teamId] no longer selects the row — it stays in the signature because the
     * port is a team-scoped contract and callers authorize against it.
     */
    @Transactional
    override fun assignPosition(teamId: TeamId, memberId: MemberId, positionId: PositionId?) {
        val shirtNumber = dsl.select(MEMBER_PROFILES.SHIRT_NUMBER)
            .from(MEMBER_PROFILES)
            .where(MEMBER_PROFILES.MEMBER_ID.eq(memberId.value))
            .fetchOne(MEMBER_PROFILES.SHIRT_NUMBER)
        writeProfile(memberId, displayName = null, positionId = positionId, shirtNumber = shirtNumber?.let { ShirtNumber(it.toInt()) })
    }

    /**
     * One place for the tenant-side profile write, shared by the single-field and whole-member paths
     * so they cannot drift.
     *
     * The position and shirt number are authoritative on both paths (null clears them); [displayName]
     * is optional, since assignPosition must not blank a name it was never given. A member with no profile row yet gets
     * one, seeded from the platform name — the only moment that column is read for this purpose.
     */
    private fun writeProfile(
        memberId: MemberId,
        displayName: DisplayName?,
        positionId: PositionId?,
        shirtNumber: ShirtNumber?,
    ) {
        val name = displayName?.value ?: profileName(memberId) ?: platformName(memberId) ?: ""
        dsl.insertInto(MEMBER_PROFILES)
            .set(MEMBER_PROFILES.MEMBER_ID, memberId.value)
            .set(MEMBER_PROFILES.DISPLAY_NAME, name)
            .set(MEMBER_PROFILES.POSITION_ID, positionId?.value)
            .set(MEMBER_PROFILES.SHIRT_NUMBER, shirtNumber?.value?.toShort())
            .onConflict(MEMBER_PROFILES.MEMBER_ID)
            .doUpdate()
            .set(MEMBER_PROFILES.DISPLAY_NAME, excluded(MEMBER_PROFILES.DISPLAY_NAME))
            .set(MEMBER_PROFILES.POSITION_ID, excluded(MEMBER_PROFILES.POSITION_ID))
            .set(MEMBER_PROFILES.SHIRT_NUMBER, excluded(MEMBER_PROFILES.SHIRT_NUMBER))
            .execute()
    }

    private fun profileName(memberId: MemberId): String? =
        dsl.select(MEMBER_PROFILES.DISPLAY_NAME)
            .from(MEMBER_PROFILES)
            .where(MEMBER_PROFILES.MEMBER_ID.eq(memberId.value))
            .fetchOne(MEMBER_PROFILES.DISPLAY_NAME)

    private fun platformName(memberId: MemberId): String? =
        dsl.select(USERS.DISPLAY_NAME)
            .from(TEAM_MEMBERS)
            .leftJoin(USERS).on(USERS.ID.eq(TEAM_MEMBERS.USER_ID))
            .where(TEAM_MEMBERS.ID.eq(memberId.value))
            .fetchOne(USERS.DISPLAY_NAME)

    @Transactional
    override fun applyMemberEdit(
        teamId: TeamId,
        memberId: MemberId,
        displayName: DisplayName,
        role: Role?,
        positionId: PositionId?,
        shirtNumber: ShirtNumber?,
        markOnboardedAt: Instant?,
        ownAccount: UserId?,
    ) {
        // The platform name is deliberately NOT written here (ADR-0026): it is the teamless fallback
        // and the onboarding seed, and a team-scoped edit updating it is exactly the cross-team
        // rename that multi-team membership turned into a bug.
        // Admin rows are locked first, then the Member's own, as in unlinkAccount.
        if (role != null && role != Role.ADMIN) requireAnotherAdmin(teamId, memberId)
        if (ownAccount != null) requireStillLinked(teamId, memberId, ownAccount)
        if (role != null) setRole(teamId, memberId, role)
        // team_members before member_profiles, the same order as deactivate, so the two cannot deadlock.
        if (markOnboardedAt != null) {
            markOnboarded(teamId, memberId, markOnboardedAt)
        }
        writeProfile(memberId, displayName = displayName, positionId = positionId, shirtNumber = shirtNumber)
    }

    override fun markOnboarded(teamId: TeamId, memberId: MemberId, at: Instant) {
        dsl.update(TEAM_MEMBERS)
            .set(TEAM_MEMBERS.ONBOARDED_AT, at.atOffset(ZoneOffset.UTC))
            .where(TEAM_MEMBERS.TEAM_ID.eq(teamId.value))
            .and(TEAM_MEMBERS.ID.eq(memberId.value))
            .and(TEAM_MEMBERS.ACTIVE.isTrue)
            .execute()
    }

    /**
     * Throws [LastAdminException] when [memberId] is the team's only active admin. Locks the team's
     * active admin rows first, so concurrent removals and demotions run this check one after another;
     * under READ COMMITTED a waiting lock re-reads a row once its holder commits, so it sees the
     * other's result. The caller must write in the same transaction.
     */
    private fun requireAnotherAdmin(teamId: TeamId, memberId: MemberId) {
        val admins = dsl.select(TEAM_MEMBERS.ID)
            .from(TEAM_MEMBERS)
            .where(TEAM_MEMBERS.TEAM_ID.eq(teamId.value))
            .and(TEAM_MEMBERS.ROLE.eq(Role.ADMIN.toDbValue()))
            .and(TEAM_MEMBERS.ACTIVE.isTrue)
            .orderBy(TEAM_MEMBERS.ID) // one lock order for every caller, so two checks cannot deadlock
            .forUpdate()
            .fetch(TEAM_MEMBERS.ID)
        if (admins == listOf(memberId.value)) throw LastAdminException(teamId)
    }

    override fun countAdmins(teamId: TeamId): Int =
        dsl.fetchCount(
            TEAM_MEMBERS,
            TEAM_MEMBERS.TEAM_ID.eq(teamId.value).and(TEAM_MEMBERS.ROLE.eq(Role.ADMIN.toDbValue())).and(TEAM_MEMBERS.ACTIVE.isTrue),
        )

    /**
     * Active members holding this position — what a delete would leave Unassigned (#219).
     *
     * Same shape as the member listing: the platform table drives (it owns membership and the active
     * flag) and the unqualified `member_profiles` joins in from the routed tenant schema, which is
     * where the assignment has lived since ADR-0026. The team id is still needed even though the
     * schema already scopes the profiles — without it, somebody removed from THIS team but active in
     * another would keep their profile row and be counted.
     */
    override fun countByPosition(teamId: TeamId, positionId: PositionId): Int =
        dsl.fetchCount(
            dsl.selectOne()
                .from(TEAM_MEMBERS)
                .join(MEMBER_PROFILES).on(MEMBER_PROFILES.MEMBER_ID.eq(TEAM_MEMBERS.ID))
                .where(MEMBER_PROFILES.POSITION_ID.eq(positionId.value))
                .and(TEAM_MEMBERS.TEAM_ID.eq(teamId.value))
                .and(TEAM_MEMBERS.ACTIVE.isTrue),
        )

    // On an existing row the invitation's role decides only for a removed member (re-joining after
    // removal); an active member is promoted by an ADMIN link and never demoted by a USER link, whichever
    // accept commits first.
    // (team_id, user_id) is UNIQUE, so a removed member's row is reactivated rather than re-inserted.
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

    @Transactional
    override fun addAccountlessMember(
        teamId: TeamId,
        memberId: MemberId,
        displayName: DisplayName,
        positionId: PositionId?,
        shirtNumber: ShirtNumber?,
    ) {
        dsl.insertInto(TEAM_MEMBERS)
            .set(TEAM_MEMBERS.ID, memberId.value)
            .set(TEAM_MEMBERS.TEAM_ID, teamId.value)
            .set(TEAM_MEMBERS.ROLE, Role.USER.toDbValue())
            .execute()
        writeProfile(memberId, displayName = displayName, positionId = positionId, shirtNumber = shirtNumber)
    }

    @Transactional
    override fun linkAccount(teamId: TeamId, memberId: MemberId, userId: UserId) {
        // Role USER too: a Member without an Account cannot be Admin (V022).
        dsl.update(TEAM_MEMBERS)
            .setNull(TEAM_MEMBERS.USER_ID)
            .set(TEAM_MEMBERS.ROLE, Role.USER.toDbValue())
            .where(TEAM_MEMBERS.TEAM_ID.eq(teamId.value))
            .and(TEAM_MEMBERS.USER_ID.eq(userId.value))
            .and(TEAM_MEMBERS.ACTIVE.isFalse)
            .execute()
        // The unique (team_id, user_id) constraint: the Account got a Member in this team in the meantime.
        val linked = refusingDuplicate("team_members_team_id_user_id", { AlreadyMemberException() }) {
            dsl.update(TEAM_MEMBERS)
                .set(TEAM_MEMBERS.USER_ID, userId.value)
                .where(TEAM_MEMBERS.TEAM_ID.eq(teamId.value))
                .and(TEAM_MEMBERS.ID.eq(memberId.value))
                .and(TEAM_MEMBERS.USER_ID.isNull)
                .and(TEAM_MEMBERS.ACTIVE.isTrue)
                .execute()
        }
        // Thrown, not returned, so the release above is rolled back with it.
        if (linked != 1) throw MemberNotClaimableException(memberId)
    }

    // Locks the row, so an Unlink waits for this transaction or has committed before it.
    private fun requireStillLinked(teamId: TeamId, memberId: MemberId, userId: UserId) {
        dsl.select(TEAM_MEMBERS.ID)
            .from(TEAM_MEMBERS)
            .where(TEAM_MEMBERS.TEAM_ID.eq(teamId.value))
            .and(TEAM_MEMBERS.ID.eq(memberId.value))
            .and(TEAM_MEMBERS.USER_ID.eq(userId.value))
            .and(TEAM_MEMBERS.ACTIVE.isTrue)
            .forUpdate()
            .fetchOne() ?: throw MemberNotFoundException(memberId)
    }

    private fun setRole(teamId: TeamId, memberId: MemberId, role: Role) {
        val updated = dsl.update(TEAM_MEMBERS)
            .set(TEAM_MEMBERS.ROLE, role.toDbValue())
            .where(TEAM_MEMBERS.TEAM_ID.eq(teamId.value))
            .and(TEAM_MEMBERS.ID.eq(memberId.value))
            .and(TEAM_MEMBERS.ACTIVE.isTrue)
            // An Unlink may have committed since the caller saw an Account; V022 would answer that with a 500.
            .and(if (role == Role.ADMIN) TEAM_MEMBERS.USER_ID.isNotNull else DSL.noCondition())
            .execute()
        if (role == Role.ADMIN && updated == 0) throw NoAccountException(memberId)
    }

    private companion object {
        val log = LoggerFactory.getLogger(JooqTeamMemberRepositoryAdapter::class.java)
        val TENANT_OR_PLATFORM_NAME = DSL.coalesce(MEMBER_PROFILES.DISPLAY_NAME, USERS.DISPLAY_NAME)
        val ONBOARDED = DSL.field(TEAM_MEMBERS.ONBOARDED_AT.isNotNull)
    }
}
