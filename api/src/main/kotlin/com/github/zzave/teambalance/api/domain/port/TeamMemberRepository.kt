package com.github.zzave.teambalance.api.domain.port

import com.github.zzave.teambalance.api.domain.model.DisplayName
import com.github.zzave.teambalance.api.domain.model.MemberId
import com.github.zzave.teambalance.api.domain.model.PositionId
import com.github.zzave.teambalance.api.domain.model.Role
import com.github.zzave.teambalance.api.domain.model.ShirtNumber
import com.github.zzave.teambalance.api.domain.model.TeamId
import com.github.zzave.teambalance.api.domain.model.TeamMember
import com.github.zzave.teambalance.api.domain.model.TenantRouting
import com.github.zzave.teambalance.api.domain.model.UserId
import java.time.Instant
import java.util.UUID

// Cohesive data-access surface for team_members; the member-management feature grew it past the
// default 11-function limit. Splitting a single port/adapter would be artificial.
@Suppress("TooManyFunctions")
interface TeamMemberRepository {
    fun findByTeamId(teamId: TeamId): List<TeamMember>
    fun findDisplayName(teamId: TeamId, memberId: MemberId): DisplayName?
    fun findMembersByIds(teamId: TeamId, memberIds: Set<MemberId>): Map<MemberId, TeamMember>

    /** Which of [memberIds] are Members who left [teamId]. */
    fun findFormerMemberIds(teamId: TeamId, memberIds: Set<MemberId>): Set<MemberId>

    /** The Account's role on the team, or null if it has no active membership there. Keyed by Account, never by Member. */
    fun findRole(teamId: TeamId, userId: UserId): Role?

    /** The role of an active Member of the team, or null when [memberId] is no active Member of [teamId]. */
    fun findRoleOfMember(teamId: TeamId, memberId: MemberId): Role?

    /** The active Member the Account is in this team, or null when it has none (never joined, or removed). Resolved per request. */
    fun findMemberId(teamId: TeamId, userId: UserId): MemberId?

    /**
     * Team id and schema for this team and this user, from ONE row. Null covers both "no such team"
     * and "not yours", indistinguishably, so the team id space cannot be probed (ADR-0023 §1).
     */
    fun findTenantRouting(teamId: TeamId, userId: UserId): TenantRouting?

    /** Null for none and for several: with several there is no defensible pick (ADR-0023 §3). */
    fun findSoleTenantRouting(userId: UserId): TenantRouting?

    /**
     * Joins the user to the team at [role], whether or not they were a member before. A previously
     * removed member comes back at [role], never at their old one. If they are already an active member
     * the call promotes them to [role] when it is higher (an ADMIN handover link makes an existing USER
     * an ADMIN) and is otherwise a no-op.
     */
    fun addMember(teamId: TeamId, userId: UserId, role: Role = Role.USER)

    /** Adds a Member without an Account (ADR-0051), at Role USER and not onboarded, with its profile, as ONE unit. */
    fun addAccountlessMember(
        teamId: TeamId,
        memberId: MemberId,
        displayName: DisplayName,
        positionId: PositionId?,
        shirtNumber: ShirtNumber?,
    )

    /**
     * Links [userId] to an active Accountless Member of the team, as ONE unit. An inactive row the Account still holds
     * on this team gives up its Account first (UNIQUE(team_id, user_id)).
     *
     * Changes nothing and throws when [memberId] is no such Member, or the Account has a Member in the team.
     */
    fun linkAccount(teamId: TeamId, memberId: MemberId, userId: UserId)

    /**
     * Takes the Account off an active Member, which keeps its team data and becomes a not-onboarded USER. Returns that
     * Account, or null when the Member had none. Throws LastAdminException as [deactivate] does.
     */
    fun unlinkAccount(teamId: TeamId, memberId: MemberId): UserId?

    fun updateRole(teamId: TeamId, memberId: MemberId, role: Role)

    /**
     * Soft-removes a member from the team by setting active=false. Throws LastAdminException, checked
     * in the same transaction as the write, when the member is the team's only active admin.
     */
    fun deactivate(teamId: TeamId, memberId: MemberId)

    /** Assigns [positionId] to an active member, or clears the assignment when null. */
    fun assignPosition(teamId: TeamId, memberId: MemberId, positionId: PositionId?)

    /**
     * Applies a validated member edit — display name, [role], [positionId], [shirtNumber], and (when
     * [markOnboardedAt] is non-null) the one-time onboarding stamp — as ONE unit. All guards are the
     * caller's responsibility and run before this, except the last-admin rule: demoting the team's
     * only active admin throws LastAdminException, checked in the same transaction as the write. A
     * null [role] leaves the role untouched. Making a Member without an Account Admin throws NoAccountException.
     * [ownAccount] is given for a write on the caller's own Member: it throws MemberNotFoundException, writing
     * nothing, when that Member is no longer theirs.
     */
    fun applyMemberEdit(
        teamId: TeamId,
        memberId: MemberId,
        displayName: DisplayName,
        role: Role?,
        positionId: PositionId?,
        shirtNumber: ShirtNumber?,
        markOnboardedAt: Instant? = null,
        ownAccount: UserId? = null,
    )

    fun markOnboarded(teamId: TeamId, memberId: MemberId, at: Instant)

    /** Number of active ADMIN members on the team. */
    fun countAdmins(teamId: TeamId): Int

    /** Active members currently assigned [positionId] — what a position delete would leave Unassigned. */
    fun countByPosition(teamId: TeamId, positionId: PositionId): Int
}
