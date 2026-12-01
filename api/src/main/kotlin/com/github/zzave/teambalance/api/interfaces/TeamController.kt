package com.github.zzave.teambalance.api.interfaces

import com.github.zzave.teambalance.api.application.ActiveTeamService
import com.github.zzave.teambalance.api.application.CreatedTeam
import com.github.zzave.teambalance.api.application.TeamService
import com.github.zzave.teambalance.api.domain.model.CreationCode
import com.github.zzave.teambalance.api.domain.model.Slug
import com.github.zzave.teambalance.api.domain.port.CurrentUserGateway
import com.github.zzave.teambalance.api.interfaces.generated.endpoint.ActivateTeam
import com.github.zzave.teambalance.api.interfaces.generated.endpoint.CreateMemberlessTeam
import com.github.zzave.teambalance.api.interfaces.generated.endpoint.CreateTeam
import com.github.zzave.teambalance.api.interfaces.generated.model.Team
import org.springframework.web.bind.annotation.RestController

@RestController
class TeamController(
    private val teamService: TeamService,
    private val activeTeamService: ActiveTeamService,
    private val currentUserGateway: CurrentUserGateway,
) : CreateTeam.Handler,
    CreateMemberlessTeam.Handler,
    ActivateTeam.Handler {

    override suspend fun createTeam(request: CreateTeam.Request): CreateTeam.Response<*> {
        val founderId = currentUserGateway.requireCurrentUserId()
        val created = teamService.createTeam(
            founderId = founderId,
            rawName = request.body.name,
            rawSlug = request.body.slug,
            creationCode = CreationCode(request.body.creationCode.trim()),
            language = request.body.language?.consume(),
        )
        return CreateTeam.Response201(created.toDto())
    }

    override suspend fun createMemberlessTeam(
        request: CreateMemberlessTeam.Request,
    ): CreateMemberlessTeam.Response<*> {
        val adminId = currentUserGateway.requireCurrentUserId()
        val created = teamService.createMemberlessTeam(
            adminId = adminId,
            rawName = request.body.name,
            rawSlug = request.body.slug,
        )
        return CreateMemberlessTeam.Response201(created.toDto())
    }

    override suspend fun activateTeam(request: ActivateTeam.Request): ActivateTeam.Response<*> {
        val userId = currentUserGateway.requireCurrentUserId()
        val activated = activeTeamService.activateBySlug(userId, Slug(request.path.slug))
            ?: return ActivateTeam.Response404
        return ActivateTeam.Response200(activated.produce())
    }
}

private fun CreatedTeam.toDto() = Team(
    id = id.produce(),
    name = name.value,
    slug = slug.value,
)
