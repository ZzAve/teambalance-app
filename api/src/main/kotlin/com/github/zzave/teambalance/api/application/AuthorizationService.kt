package com.github.zzave.teambalance.api.application

import com.github.zzave.teambalance.api.domain.exception.ActAsExpiredException
import com.github.zzave.teambalance.api.domain.exception.MemberNotFoundException
import com.github.zzave.teambalance.api.domain.exception.NoTeamMembershipException
import com.github.zzave.teambalance.api.domain.exception.NotTeamAdminException
import com.github.zzave.teambalance.api.domain.exception.NotUnderActAsException
import com.github.zzave.teambalance.api.domain.model.Role
import com.github.zzave.teambalance.api.domain.model.TeamId
import com.github.zzave.teambalance.api.domain.model.UserId
import com.github.zzave.teambalance.api.domain.port.ActAsGateway
import com.github.zzave.teambalance.api.domain.port.TeamMemberRepository

/**
 * SECURITY CONTRACT — this primitive is only as safe as its arguments:
 * - [userId] MUST be the authenticated principal (from the session, e.g. `UserContext.get()`),
 *   never a user-supplied id from a request body/path/query — otherwise this is trivially bypassed.
 *   The one exception is [requireRealMember], which asks about any user's row.
 * - [teamId] MAY be caller-influenced — a slug in a shared link, a Team picked in the switcher — and
 *   is made safe by being validated here rather than by never reaching here. A team id that fails
 *   both sources must resolve to **no tenant** (`TenantContext.NO_TENANT_SCHEMA`), never to `public`
 *   and never to the caller's previous Team, and must be indistinguishable from "no such team".
 * - The Virtual Member keys off an **actively entered, unexpired** grant for *this* caller and *this*
 *   team, never off `isPlatformAdmin` — that would make an ordinary session silently admin of
 *   whatever tenant it happened to be routed to (ADR-0024 §2).
 *
 * The check is fail-closed: a missing, inactive, or wrong-team membership with no grant behind it
 * yields no role and is therefore neither a member nor an admin.
 */
class AuthorizationService(
    private val teamMemberRepository: TeamMemberRepository,
    private val actAsGateway: ActAsGateway,
) {
    fun isAdmin(userId: UserId, teamId: TeamId): Boolean = findRole(userId, teamId) == Role.ADMIN

    fun requireAdmin(userId: UserId, teamId: TeamId) {
        if (isAdmin(userId, teamId)) return
        throw lapsedOr(userId) { NotTeamAdminException(userId, teamId) }
    }

    /** True when [userId] is an active member of [teamId], regardless of role. */
    fun isMember(userId: UserId, teamId: TeamId): Boolean = findRole(userId, teamId) != null

    /**
     * Asserts [userId] is an active member of [teamId] — the gate for team-scoped writes that any
     * member may perform (e.g. trust-based attendance editing, ADR-0003). Fail-closed: a non-member
     * yields no role and is rejected. Same security contract as [requireAdmin] on its arguments.
     */
    fun requireMember(userId: UserId, teamId: TeamId) {
        if (isMember(userId, teamId)) return
        throw lapsedOr(userId) { NoTeamMembershipException(userId) }
    }

    /**
     * Asserts [userId] has a real `team_members` row in [teamId]. Unlike [requireMember], the
     * **Virtual Member** of an **Act-as** grant never satisfies it. Throws [MemberNotFoundException] (a 404).
     *
     * [userId] may be any user's id, also one taken from a request. This grants the caller nothing:
     * call [requireMember] or [requireAdmin] on the caller first.
     */
    fun requireRealMember(userId: UserId, teamId: TeamId) {
        teamMemberRepository.findRole(teamId, userId) ?: throw MemberNotFoundException(userId)
    }

    /**
     * Refuses the whole operation when the request runs under **Act-as** ([NotUnderActAsException]),
     * for operations that act as the caller's own person (ADR-0039 §"Act-as").
     */
    fun requireNotUnderActAs() {
        if (actAsGateway.current() != null) throw NotUnderActAsException()
    }

    private fun findRole(userId: UserId, teamId: TeamId): Role? =
        teamMemberRepository.findRole(teamId, userId)
            ?: Role.ADMIN.takeIf { isActingAs(userId, teamId) }

    private fun isActingAs(userId: UserId, teamId: TeamId): Boolean =
        actAsGateway.current()?.let { it.userId == userId && it.teamId == teamId } == true

    private inline fun lapsedOr(userId: UserId, otherwise: () -> RuntimeException): RuntimeException =
        if (actAsGateway.lapsed()?.userId == userId) ActAsExpiredException(userId) else otherwise()
}
