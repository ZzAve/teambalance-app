package com.github.zzave.teambalance.api.application

import com.github.zzave.teambalance.api.domain.exception.CannotChangeOwnRoleException
import com.github.zzave.teambalance.api.domain.exception.LastAdminException
import com.github.zzave.teambalance.api.domain.exception.MemberNotFoundException
import com.github.zzave.teambalance.api.domain.exception.NameTakenException
import com.github.zzave.teambalance.api.domain.exception.PositionNotFoundException
import com.github.zzave.teambalance.api.domain.exception.ShirtNumberTakenException
import com.github.zzave.teambalance.api.domain.model.DisplayName
import com.github.zzave.teambalance.api.domain.model.PositionId
import com.github.zzave.teambalance.api.domain.model.Role
import com.github.zzave.teambalance.api.domain.model.ShirtNumber
import com.github.zzave.teambalance.api.domain.model.TeamId
import com.github.zzave.teambalance.api.domain.model.TeamMember
import com.github.zzave.teambalance.api.domain.model.UserId
import com.github.zzave.teambalance.api.domain.port.PositionRepository
import com.github.zzave.teambalance.api.domain.port.TeamMemberRepository
import com.github.zzave.teambalance.api.domain.port.UserRepository
import java.time.Clock
import java.time.Instant

private const val MAX_DISPLAY_NAME_LENGTH = 100

class MemberService(
    private val userRepository: UserRepository,
    private val teamMemberRepository: TeamMemberRepository,
    private val positionRepository: PositionRepository,
    private val authorizationService: AuthorizationService,
    private val clock: Clock,
    private val demoProtection: DemoProtection? = null,
) {
    fun getMember(teamId: TeamId, userId: UserId): TeamMember =
        teamMemberRepository.findByTeamId(teamId).firstOrNull { it.userId == userId }
            ?: throw MemberNotFoundException(userId)

    fun listMembers(teamId: TeamId): List<TeamMember> = teamMemberRepository.findByTeamId(teamId)

    fun updateOwnDisplayName(teamId: TeamId, userId: UserId, rawName: String): TeamMember {
        applyDisplayName(teamId, userId, rawName)
        return getMember(teamId, userId)
    }

    fun updateMember(
        callerId: UserId,
        teamId: TeamId,
        targetUserId: UserId,
        rawName: String,
        role: Role,
        positionId: PositionId? = null,
        shirtNumber: Int? = null,
    ): TeamMember {
        if (callerId != targetUserId) authorizationService.requireAdmin(callerId, teamId)

        val currentRole = teamMemberRepository.findRole(teamId, targetUserId)
            ?: throw MemberNotFoundException(targetUserId)
        val roleChanged = role != currentRole
        if (roleChanged) demoProtection?.requireNotProtected(teamId, targetUserId)
        guardRoleChange(callerId, targetUserId, teamId, currentRole, role, roleChanged)
        requirePositionInThisTeam(positionId)
        val name = normalizeAndValidateName(teamId, targetUserId, rawName)
        val number = validateShirtNumber(teamId, targetUserId, shirtNumber)

        teamMemberRepository.applyMemberEdit(teamId, targetUserId, name, role, positionId, number)
        return getMember(teamId, targetUserId)
    }

    private fun guardRoleChange(
        callerId: UserId,
        targetUserId: UserId,
        teamId: TeamId,
        currentRole: Role,
        newRole: Role,
        roleChanged: Boolean,
    ) {
        if (!roleChanged) return
        if (callerId == targetUserId && newRole == Role.ADMIN) throw CannotChangeOwnRoleException(callerId)
        if (currentRole == Role.ADMIN && newRole == Role.USER && teamMemberRepository.countAdmins(teamId) <= 1) {
            throw LastAdminException(teamId)
        }
    }

    private fun requirePositionInThisTeam(positionId: PositionId?) {
        if (positionId != null && !positionRepository.exists(positionId)) {
            throw PositionNotFoundException(positionId)
        }
    }

    fun completeOnboarding(
        userId: UserId,
        teamId: TeamId,
        rawName: String,
        positionId: PositionId?,
        shirtNumber: Int? = null,
    ): TeamMember {
        val currentRole = teamMemberRepository.findRole(teamId, userId)
            ?: throw MemberNotFoundException(userId)
        requirePositionInThisTeam(positionId)
        val name = normalizeAndValidateName(teamId, userId, rawName)
        val number = validateShirtNumber(teamId, userId, shirtNumber) ?: getMember(teamId, userId).shirtNumber

        teamMemberRepository.applyMemberEdit(teamId, userId, name, currentRole, positionId, number, Instant.now(clock))
        return getMember(teamId, userId)
    }

    fun removeMember(callerId: UserId, teamId: TeamId, targetUserId: UserId) {
        authorizationService.requireAdmin(callerId, teamId)
        demoProtection?.requireNotProtected(teamId, targetUserId)
        val targetRole = teamMemberRepository.findRole(teamId, targetUserId)
            ?: throw MemberNotFoundException(targetUserId)
        if (targetRole == Role.ADMIN && teamMemberRepository.countAdmins(teamId) <= 1) {
            throw LastAdminException(teamId)
        }
        teamMemberRepository.deactivate(teamId, targetUserId)
    }

    private fun normalizeAndValidateName(teamId: TeamId, targetUserId: UserId, rawName: String): DisplayName {
        val name = rawName.trim()
        require(name.isNotBlank() && name.length <= MAX_DISPLAY_NAME_LENGTH) {
            "Display name must be 1..$MAX_DISPLAY_NAME_LENGTH characters"
        }
        val taken = teamMemberRepository.findByTeamId(teamId)
            .any { it.userId != targetUserId && it.displayName.value.equals(name, ignoreCase = true) }
        if (taken) throw NameTakenException(name)
        return DisplayName(name)
    }

    private fun validateShirtNumber(teamId: TeamId, targetUserId: UserId, rawNumber: Int?): ShirtNumber? {
        val number = rawNumber?.let(::ShirtNumber) ?: return null
        val taken = teamMemberRepository.findByTeamId(teamId)
            .any { it.userId != targetUserId && it.shirtNumber == number }
        if (taken) throw ShirtNumberTakenException(number)
        return number
    }

    private fun applyDisplayName(teamId: TeamId, targetUserId: UserId, rawName: String) {
        val name = normalizeAndValidateName(teamId, targetUserId, rawName)
        val user = userRepository.findById(targetUserId) ?: throw MemberNotFoundException(targetUserId)
        userRepository.save(user.copy(displayName = name))
    }
}
