package com.github.zzave.teambalance.api.interfaces

import com.github.zzave.teambalance.api.application.ActAsService
import com.github.zzave.teambalance.api.application.AuthorizationService
import com.github.zzave.teambalance.api.application.EnteredActAs
import com.github.zzave.teambalance.api.domain.model.ActAs as DomainActAs
import com.github.zzave.teambalance.api.domain.model.ActorKind
import com.github.zzave.teambalance.api.domain.model.TeamId
import com.github.zzave.teambalance.api.domain.port.CurrentTeamGateway
import com.github.zzave.teambalance.api.domain.port.CurrentUserGateway
import com.github.zzave.teambalance.api.interfaces.generated.endpoint.EnterActAs
import com.github.zzave.teambalance.api.interfaces.generated.endpoint.ExitActAs
import com.github.zzave.teambalance.api.interfaces.generated.endpoint.ListActAsRecords
import com.github.zzave.teambalance.api.interfaces.generated.endpoint.ListPlatformTeams
import com.github.zzave.teambalance.api.interfaces.generated.model.ActAs
import com.github.zzave.teambalance.api.interfaces.generated.model.ActAsRecord
import com.github.zzave.teambalance.api.interfaces.generated.model.ActAsRecordList
import com.github.zzave.teambalance.api.interfaces.generated.model.PlatformTeamList
import org.springframework.web.bind.annotation.RestController
import java.util.UUID

@RestController
class ActAsController(
    private val actAsService: ActAsService,
    private val authorizationService: AuthorizationService,
    private val currentUserGateway: CurrentUserGateway,
    private val currentTeamGateway: CurrentTeamGateway,
) : ListPlatformTeams.Handler,
    EnterActAs.Handler,
    ExitActAs.Handler,
    ListActAsRecords.Handler {

    override suspend fun listPlatformTeams(request: ListPlatformTeams.Request): ListPlatformTeams.Response<*> {
        val callerId = currentUserGateway.requireCurrentUserId()
        return ListPlatformTeams.Response200(PlatformTeamList(actAsService.teamsToEnter(callerId).map { it.produce() }))
    }

    override suspend fun enterActAs(request: EnterActAs.Request): EnterActAs.Response<*> {
        val callerId = currentUserGateway.requireCurrentUserId()
        val teamId = TeamId(UUID.fromString(request.body.teamId))
        return EnterActAs.Response200(actAsService.enter(callerId, teamId).produce())
    }

    override suspend fun exitActAs(request: ExitActAs.Request): ExitActAs.Response<*> {
        actAsService.exit(currentUserGateway.requireCurrentUserId())
        return ExitActAs.Response204
    }

    override suspend fun listActAsRecords(request: ListActAsRecords.Request): ListActAsRecords.Response<*> {
        val teamId = currentTeamGateway.requireCurrentTeamId()
        authorizationService.requireAdmin(currentUserGateway.requireCurrentUserId(), teamId)
        return ListActAsRecords.Response200(ActAsRecordList(actAsService.recordsFor(teamId).map { it.produce() }))
    }
}

internal fun EnteredActAs.produce() = ActAs(team = team.produce(), expiresAt = actAs.expiresAt.toString())

private fun DomainActAs.produce() = ActAsRecord(
    actorKind = actorKind.produce(),
    enteredAt = enteredAt.toString(),
    lastActiveAt = lastActiveAt.toString(),
    exitedAt = exitedAt?.toString(),
)

private fun ActorKind.produce(): String = when (this) {
    ActorKind.MEMBER -> "MEMBER"
    ActorKind.PLATFORM_ADMIN -> "PLATFORM_ADMIN"
}
