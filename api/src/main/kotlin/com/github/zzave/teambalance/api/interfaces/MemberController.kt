package com.github.zzave.teambalance.api.interfaces

import com.github.zzave.teambalance.api.application.AuthorizationService
import com.github.zzave.teambalance.api.application.MemberService
import com.github.zzave.teambalance.api.domain.model.Role
import com.github.zzave.teambalance.api.domain.model.TeamMember
import com.github.zzave.teambalance.api.domain.port.CurrentTeamGateway
import com.github.zzave.teambalance.api.domain.port.CurrentUserGateway
import com.github.zzave.teambalance.api.interfaces.generated.endpoint.AddMember
import com.github.zzave.teambalance.api.interfaces.generated.endpoint.CompleteOnboarding
import com.github.zzave.teambalance.api.interfaces.generated.endpoint.GetCurrentMember
import com.github.zzave.teambalance.api.interfaces.generated.endpoint.ListMembers
import com.github.zzave.teambalance.api.interfaces.generated.endpoint.RemoveMember
import com.github.zzave.teambalance.api.interfaces.generated.endpoint.UnlinkMember
import com.github.zzave.teambalance.api.interfaces.generated.endpoint.UpdateMember
import com.github.zzave.teambalance.api.interfaces.generated.model.Member
import com.github.zzave.teambalance.api.interfaces.generated.model.MemberList
import com.github.zzave.teambalance.api.interfaces.generated.model.MemberPosition
import com.github.zzave.teambalance.api.interfaces.generated.model.Role as GeneratedRole
import org.springframework.web.bind.annotation.RestController

@RestController
class MemberController(
    private val memberService: MemberService,
    private val currentUserGateway: CurrentUserGateway,
    private val currentTeamGateway: CurrentTeamGateway,
    private val authorizationService: AuthorizationService,
) : GetCurrentMember.Handler,
    ListMembers.Handler,
    AddMember.Handler,
    UpdateMember.Handler,
    CompleteOnboarding.Handler,
    RemoveMember.Handler,
    UnlinkMember.Handler {

    override suspend fun getCurrentMember(request: GetCurrentMember.Request): GetCurrentMember.Response<*> {
        val userId = currentUserGateway.requireCurrentUserId()
        val teamId = currentTeamGateway.requireCurrentTeamId()
        return GetCurrentMember.Response200(memberService.getOwnMember(teamId, userId).toDto())
    }

    override suspend fun listMembers(request: ListMembers.Request): ListMembers.Response<*> {
        val caller = currentUserGateway.requireCurrentUserId()
        val teamId = currentTeamGateway.requireCurrentTeamId()
        authorizationService.requireMember(caller, teamId)
        return ListMembers.Response200(MemberList(memberService.listMembers(teamId).map { it.toDto() }))
    }

    override suspend fun addMember(request: AddMember.Request): AddMember.Response<*> {
        val caller = currentUserGateway.requireCurrentUserId()
        val teamId = currentTeamGateway.requireCurrentTeamId()
        val added = memberService.addMember(
            callerId = caller,
            teamId = teamId,
            rawName = request.body.displayName,
            positionId = request.body.positionId?.let { it.consumePositionId() },
            shirtNumber = request.body.shirtNumber?.toIntOrMax(),
        )
        return AddMember.Response201(added.toDto())
    }

    override suspend fun updateMember(request: UpdateMember.Request): UpdateMember.Response<*> {
        val caller = currentUserGateway.requireCurrentUserId()
        val teamId = currentTeamGateway.requireCurrentTeamId()
        // Admin-vs-self and role guards are enforced in the service, not here.
        val updated = memberService.updateMember(
            callerId = caller,
            teamId = teamId,
            targetId = request.path.userId.consumeMemberId(),
            rawName = request.body.displayName,
            role = request.body.role.consume(),
            positionId = request.body.positionId?.let { it.consumePositionId() },
            shirtNumber = request.body.shirtNumber?.toIntOrMax(),
        )
        return UpdateMember.Response200(updated.toDto())
    }

    override suspend fun completeOnboarding(request: CompleteOnboarding.Request): CompleteOnboarding.Response<*> {
        val userId = currentUserGateway.requireCurrentUserId()
        val teamId = currentTeamGateway.requireCurrentTeamId()
        // Onboarding is self-only and never changes role — the request's role field is ignored. A missing
        // shirt number keeps the current one.
        val updated = memberService.completeOnboarding(
            userId = userId,
            teamId = teamId,
            rawName = request.body.displayName,
            positionId = request.body.positionId?.let { it.consumePositionId() },
            shirtNumber = request.body.shirtNumber?.toIntOrMax(),
        )
        return CompleteOnboarding.Response200(updated.toDto())
    }

    override suspend fun removeMember(request: RemoveMember.Request): RemoveMember.Response<*> {
        val caller = currentUserGateway.requireCurrentUserId()
        val teamId = currentTeamGateway.requireCurrentTeamId()
        memberService.removeMember(caller, teamId, request.path.userId.consumeMemberId())
        return RemoveMember.Response204
    }

    override suspend fun unlinkMember(request: UnlinkMember.Request): UnlinkMember.Response<*> {
        val caller = currentUserGateway.requireCurrentUserId()
        val teamId = currentTeamGateway.requireCurrentTeamId()
        val unlinked = memberService.unlinkMember(caller, teamId, request.path.memberId.consumeMemberId())
        return UnlinkMember.Response200(unlinked.toDto())
    }
}

private fun TeamMember.toDto() = Member(
    userId = memberId.produce(),
    displayName = displayName.value,
    role = permission.produce(),
    position = positionId?.let { MemberPosition(id = it.produce(), label = position?.value ?: "") },
    onboarded = onboarded,
    shirtNumber = shirtNumber?.value?.toLong(),
    photoVersion = photoVersion?.value,
    hasAccount = accountId != null,
)

// Saturates instead of wrapping, so a number past Int range is rejected as out of range rather than
// silently becoming a valid one.
internal fun Long.toIntOrMax(): Int = if (this in Int.MIN_VALUE.toLong()..Int.MAX_VALUE.toLong()) toInt() else Int.MAX_VALUE

private fun GeneratedRole.consume(): Role = when (this) {
    GeneratedRole.USER -> Role.USER
    GeneratedRole.ADMIN -> Role.ADMIN
}

internal fun Role.produce(): GeneratedRole = when (this) {
    Role.USER -> GeneratedRole.USER
    Role.ADMIN -> GeneratedRole.ADMIN
}
