package com.github.zzave.teambalance.api.domain.port

import com.github.zzave.teambalance.api.domain.model.DisplayName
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
    fun findDisplayName(userId: UserId): DisplayName?
    fun findMembersByUserIds(teamId: TeamId, userIds: Set<UserId>): Map<UserId, TeamMember>

    /** The user's role on the team, or null if they have no active membership there. */
    fun findRole(teamId: TeamId, userId: UserId): Role?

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

    fun updateRole(teamId: TeamId, userId: UserId, role: Role)

    /**
     * Soft-removes a member from the team by setting active=false. Throws LastAdminException, checked
     * in the same transaction as the write, when the member is the team's only active admin.
     */
    fun deactivate(teamId: TeamId, userId: UserId)

    /** Assigns [positionId] to an active member, or clears the assignment when null. */
    fun assignPosition(teamId: TeamId, userId: UserId, positionId: PositionId?)

    /**
     * Applies a validated member edit — display name, [role], [positionId], [shirtNumber], and (when
     * [markOnboardedAt] is non-null) the one-time onboarding stamp — as ONE unit. All guards are the
     * caller's responsibility and run before this, except the last-admin rule: demoting the team's
     * only active admin throws LastAdminException, checked in the same transaction as the write. A
     * null [role] leaves the role untouched.
     */
    fun applyMemberEdit(
        teamId: TeamId,
        userId: UserId,
        displayName: DisplayName,
        role: Role?,
        positionId: PositionId?,
        shirtNumber: ShirtNumber?,
        markOnboardedAt: Instant? = null,
    )

    fun markOnboarded(teamId: TeamId, userId: UserId, at: Instant)

    /** Number of active ADMIN members on the team. */
    fun countAdmins(teamId: TeamId): Int

    /** Active members currently assigned [positionId] — what a position delete would leave Unassigned. */
    fun countByPosition(teamId: TeamId, positionId: PositionId): Int
}
