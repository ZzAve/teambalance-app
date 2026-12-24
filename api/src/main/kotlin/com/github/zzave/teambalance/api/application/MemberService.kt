package com.github.zzave.teambalance.api.application

import com.github.zzave.teambalance.api.domain.exception.CannotChangeOwnRoleException
import com.github.zzave.teambalance.api.domain.exception.CannotUnlinkSelfException
import com.github.zzave.teambalance.api.domain.exception.LastAdminException
import com.github.zzave.teambalance.api.domain.exception.MemberNotFoundException
import com.github.zzave.teambalance.api.domain.exception.NameTakenException
import com.github.zzave.teambalance.api.domain.exception.NoAccountException
import com.github.zzave.teambalance.api.domain.exception.PositionNotFoundException
import com.github.zzave.teambalance.api.domain.exception.ShirtNumberTakenException
import com.github.zzave.teambalance.api.domain.model.DisplayName
import com.github.zzave.teambalance.api.domain.model.MemberId
import com.github.zzave.teambalance.api.domain.model.PositionId
import com.github.zzave.teambalance.api.domain.model.Role
import com.github.zzave.teambalance.api.domain.model.ShirtNumber
import com.github.zzave.teambalance.api.domain.model.TeamId
import com.github.zzave.teambalance.api.domain.model.TeamMember
import com.github.zzave.teambalance.api.domain.model.UserId
import com.github.zzave.teambalance.api.domain.port.CalendarLinkRepository
import com.github.zzave.teambalance.api.domain.port.InvitationRepository
import com.github.zzave.teambalance.api.domain.port.PositionRepository
import com.github.zzave.teambalance.api.domain.port.TeamMemberRepository
import com.github.zzave.teambalance.api.domain.port.UserRepository
import java.time.Clock
import java.time.Instant

private const val MAX_DISPLAY_NAME_LENGTH = 100

@Suppress("TooManyFunctions")
class MemberService(
    private val userRepository: UserRepository,
    private val teamMemberRepository: TeamMemberRepository,
    private val positionRepository: PositionRepository,
    private val authorizationService: AuthorizationService,
    private val clock: Clock,
    private val invitationRepository: InvitationRepository,
    private val calendarLinkRepository: CalendarLinkRepository,
    private val demoProtection: DemoProtection? = null,
) {
    fun getMember(teamId: TeamId, memberId: MemberId): TeamMember =
        teamMemberRepository.findByTeamId(teamId).firstOrNull { it.memberId == memberId }
            ?: throw MemberNotFoundException(memberId)

    /** The caller's own Member, resolved from the Account in this Team. */
    fun getOwnMember(teamId: TeamId, userId: UserId): TeamMember =
        getMember(teamId, authorizationService.requireOwnMember(userId, teamId))

    fun listMembers(teamId: TeamId): List<TeamMember> = teamMemberRepository.findByTeamId(teamId)

    /** An Admin adds a Member without an Account (ADR-0051). Name and Shirt Number follow the rules of an edit. */
    fun addMember(
        callerId: UserId,
        teamId: TeamId,
        rawName: String,
        positionId: PositionId?,
        shirtNumber: Int?,
    ): TeamMember {
        authorizationService.requireAdmin(callerId, teamId)
        requirePositionInThisTeam(positionId)
        // A new id matches no current Member, so every name and number on the Roster counts as taken.
        val memberId = MemberId.random()
        val name = normalizeAndValidateName(teamId, memberId, rawName)
        val number = validateShirtNumber(teamId, memberId, shirtNumber)
        teamMemberRepository.addAccountlessMember(teamId, memberId, name, positionId, number)
        return getMember(teamId, memberId)
    }

    /**
     * Renames the caller within their team. Self-only — the controller enforces that [userId] is the
     * authenticated principal. The name is trimmed and must stay unique within the team
     * (case-insensitive), ignoring the caller's own current name so a no-op rename is allowed.
     */
    fun updateOwnDisplayName(teamId: TeamId, userId: UserId, rawName: String): TeamMember {
        val memberId = authorizationService.requireOwnMember(userId, teamId)
        applyDisplayName(teamId, memberId, userId, rawName)
        return getMember(teamId, memberId)
    }

    /**
     * Edits a member's display name and role. Self-edits (caller == target) skip the admin check so a
     * member can still rename themselves; editing anyone else requires the caller to be a team admin.
     * Role changes are guarded: a caller may not elevate their own role, and the team must always keep
     * at least one admin. A non-null [positionId] must identify a position of this team; null clears the
     * assignment (the backend is lenient — "required when positions exist" is a frontend concern). The
     * [shirtNumber] is the member's full state too: null clears it. All guards are checked before any
     * write so a rejected change leaves the name untouched.
     */
    fun updateMember(
        callerId: UserId,
        teamId: TeamId,
        targetId: MemberId,
        rawName: String,
        role: Role,
        positionId: PositionId? = null,
        shirtNumber: Int? = null,
    ): TeamMember {
        // Self is the caller's Member id in this Team, never the Account id: the two are different values.
        val callerMemberId = authorizationService.memberIdOf(callerId, teamId)
        if (callerMemberId != targetId) authorizationService.requireAdmin(callerId, teamId)

        val target = getMember(teamId, targetId)
        if (role == Role.ADMIN && target.accountId == null) throw NoAccountException(targetId)
        val currentRole = target.permission
        val roleChanged = role != currentRole
        // The demo personas are Accounts, so the protection looks at the Account behind the target Member.
        if (roleChanged) target.accountId?.let { demoProtection?.requireNotProtected(teamId, it) }
        guardRoleChange(callerMemberId, targetId, teamId, currentRole, role, roleChanged)
        requirePositionInThisTeam(positionId)
        val name = normalizeAndValidateName(teamId, targetId, rawName)
        val number = validateShirtNumber(teamId, targetId, shirtNumber)

        val ownAccount = callerId.takeIf { callerMemberId == targetId }
        teamMemberRepository.applyMemberEdit(teamId, targetId, name, role, positionId, number, ownAccount = ownAccount)
        return getMember(teamId, targetId)
    }

    private fun guardRoleChange(
        callerMemberId: MemberId?,
        targetId: MemberId,
        teamId: TeamId,
        currentRole: Role,
        newRole: Role,
        roleChanged: Boolean,
    ) {
        if (!roleChanged) return
        if (callerMemberId == targetId && newRole == Role.ADMIN) throw CannotChangeOwnRoleException(targetId)
        if (currentRole == Role.ADMIN && newRole == Role.USER && teamMemberRepository.countAdmins(teamId) <= 1) {
            throw LastAdminException(teamId)
        }
    }

    // A non-null position must exist in this tenant; null clears the assignment. Takes no team id
    // since ADR-0026: the routed schema is what makes a position "this team's", so there is nothing
    // left to compare it against — an id from another team is simply not a row this can see.
    private fun requirePositionInThisTeam(positionId: PositionId?) {
        if (positionId != null && !positionRepository.exists(positionId)) {
            throw PositionNotFoundException(positionId)
        }
    }

    /**
     * Completes the caller's one-time onboarding: applies the member's own display name and position
     * and stamps onboarded_at, as one unit. Role is left untouched. A null [shirtNumber] keeps the
     * current number, so one an Admin set beforehand is carried over; a value sets it, validated like
     * an edit.
     * Idempotent: re-running keeps the member onboarded and simply re-applies name/position. The
     * controller enforces that [userId] is the authenticated principal (self-only).
     */
    fun completeOnboarding(
        userId: UserId,
        teamId: TeamId,
        rawName: String,
        positionId: PositionId?,
        shirtNumber: Int? = null,
    ): TeamMember {
        val memberId = authorizationService.requireOwnMember(userId, teamId)
        requirePositionInThisTeam(positionId)
        val name = normalizeAndValidateName(teamId, memberId, rawName)
        val number = validateShirtNumber(teamId, memberId, shirtNumber) ?: getMember(teamId, memberId).shirtNumber

        teamMemberRepository.applyMemberEdit(
            teamId, memberId, name, null, positionId, number, Instant.now(clock), ownAccount = userId,
        )
        return getMember(teamId, memberId)
    }

    fun removeMember(callerId: UserId, teamId: TeamId, targetId: MemberId) {
        authorizationService.requireAdmin(callerId, teamId)
        val target = getMember(teamId, targetId)
        target.accountId?.let { demoProtection?.requireNotProtected(teamId, it) }
        val targetRole = target.permission
        if (targetRole == Role.ADMIN && teamMemberRepository.countAdmins(teamId) <= 1) {
            throw LastAdminException(teamId)
        }
        // First, so a failed removal costs a link and not the other way round. Re-adding never revives an old link.
        invitationRepository.expireClaims(targetId, clock.instant())
        teamMemberRepository.deactivate(teamId, targetId)
    }

    /**
     * An Admin corrects a wrong link (ADR-0051): the Member stays with its data, the Account leaves the team.
     * Calendar links are those of the routed tenant, which is [teamId]'s.
     */
    fun unlinkMember(callerId: UserId, teamId: TeamId, targetId: MemberId): TeamMember {
        authorizationService.requireAdmin(callerId, teamId)
        val accountId = requireLinkedOtherMember(callerId, teamId, targetId)
        demoProtection?.requireNotProtected(teamId, accountId)
        // As on removal, first: no claim link may outlive the link it would take over.
        invitationRepository.expireClaims(targetId, clock.instant())
        val unlinked = teamMemberRepository.unlinkAccount(teamId, targetId) ?: throw NoAccountException(targetId)
        // After the write: the Account has lost the team by now, and a leftover link serves nothing.
        calendarLinkRepository.deleteAllOfUser(unlinked)
        userRepository.forgetActiveTeam(unlinked, teamId)
        return getMember(teamId, targetId)
    }

    // Before any write: a refused Unlink must leave the claim link of an Accountless Member alive.
    private fun requireLinkedOtherMember(callerId: UserId, teamId: TeamId, targetId: MemberId): UserId {
        val target = getMember(teamId, targetId)
        if (authorizationService.memberIdOf(callerId, teamId) == targetId) throw CannotUnlinkSelfException(targetId)
        return target.accountId ?: throw NoAccountException(targetId)
    }

    private fun normalizeAndValidateName(teamId: TeamId, targetId: MemberId, rawName: String): DisplayName {
        val name = rawName.trim()
        require(name.isNotBlank() && name.length <= MAX_DISPLAY_NAME_LENGTH) {
            "Display name must be 1..$MAX_DISPLAY_NAME_LENGTH characters"
        }
        val taken = teamMemberRepository.findByTeamId(teamId)
            .any { it.memberId != targetId && it.displayName.value.equals(name, ignoreCase = true) }
        if (taken) throw NameTakenException(name)
        return DisplayName(name)
    }

    // Unique among the team's current members only: a removed member no longer holds one (ADR-0038).
    private fun validateShirtNumber(teamId: TeamId, targetId: MemberId, rawNumber: Int?): ShirtNumber? {
        val number = rawNumber?.let(::ShirtNumber) ?: return null
        val taken = teamMemberRepository.findByTeamId(teamId)
            .any { it.memberId != targetId && it.shirtNumber == number }
        if (taken) throw ShirtNumberTakenException(number)
        return number
    }

    private fun applyDisplayName(teamId: TeamId, memberId: MemberId, userId: UserId, rawName: String) {
        val name = normalizeAndValidateName(teamId, memberId, rawName)
        val user = userRepository.findById(userId) ?: throw MemberNotFoundException(userId)
        userRepository.save(user.copy(displayName = name))
    }
}
