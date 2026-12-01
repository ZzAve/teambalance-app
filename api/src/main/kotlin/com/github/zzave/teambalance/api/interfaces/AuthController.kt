package com.github.zzave.teambalance.api.interfaces

import com.github.zzave.teambalance.api.application.AccountService
import com.github.zzave.teambalance.api.application.ActAsService
import com.github.zzave.teambalance.api.application.AuthService
import com.github.zzave.teambalance.api.application.InviteOutcome
import com.github.zzave.teambalance.api.application.MoneyPoolService
import com.github.zzave.teambalance.api.application.PhotoService
import com.github.zzave.teambalance.api.domain.model.Email
import com.github.zzave.teambalance.api.domain.model.Role
import com.github.zzave.teambalance.api.domain.model.TeamId
import com.github.zzave.teambalance.api.domain.model.TeamSummary
import com.github.zzave.teambalance.api.domain.model.User
import com.github.zzave.teambalance.api.domain.model.UserId
import com.github.zzave.teambalance.api.domain.port.CurrentTeamGateway
import com.github.zzave.teambalance.api.interfaces.generated.endpoint.GetAuthMe
import com.github.zzave.teambalance.api.interfaces.generated.endpoint.Logout
import com.github.zzave.teambalance.api.interfaces.generated.endpoint.RequestMagicLink
import com.github.zzave.teambalance.api.interfaces.generated.endpoint.VerifyMagicLink
import com.github.zzave.teambalance.api.interfaces.generated.model.AuthenticatedUser
import com.github.zzave.teambalance.api.interfaces.generated.model.TeamRef
import com.github.zzave.teambalance.api.interfaces.generated.model.VerifiedSession
import org.slf4j.LoggerFactory
import org.springframework.dao.DataAccessException
import org.springframework.web.bind.annotation.RestController
import java.util.UUID

@RestController
class AuthController(
    private val authService: AuthService,
    private val actAsService: ActAsService,
    private val currentTeamGateway: CurrentTeamGateway,
    private val photoService: PhotoService,
    private val moneyPoolService: MoneyPoolService,
    private val accountService: AccountService,
) : RequestMagicLink.Handler,
    VerifyMagicLink.Handler,
    Logout.Handler,
    GetAuthMe.Handler {

    private val log = LoggerFactory.getLogger(AuthController::class.java)

    override suspend fun requestMagicLink(request: RequestMagicLink.Request): RequestMagicLink.Response<*> {
        val sent = authService.requestMagicLink(
            email = request.body.email.consumeEmail(),
            inviteToken = request.body.inviteToken,
            language = request.body.language?.consume(),
        )
        return if (sent) RequestMagicLink.Response202 else RequestMagicLink.Response404
    }

    override suspend fun verifyMagicLink(request: VerifyMagicLink.Request): VerifyMagicLink.Response<*> {
        val signIn = authService.verifyMagicLink(request.body.token) ?: return VerifyMagicLink.Response401
        val activeTeamId = authService.startSession(signIn.user.id)
        return VerifyMagicLink.Response200(
            VerifiedSession(
                user = describe(signIn.user, activeTeamId),
                inviteOutcome = signIn.inviteOutcome?.produce(),
            ),
        )
    }

    override suspend fun logout(request: Logout.Request): Logout.Response<*> {
        authService.endSession()
        return Logout.Response204
    }

    override suspend fun getAuthMe(request: GetAuthMe.Request): GetAuthMe.Response<*> =
        authService.currentUser()
            ?.let { GetAuthMe.Response200(describeWithMoneyPool(describe(it, currentTeamGateway.findCurrentTeamId()))) }
            ?: GetAuthMe.Response401

    private fun describeWithMoneyPool(user: AuthenticatedUser) =
        user.copy(moneyPoolEnabled = user.activeTeam?.let { readMoneyPoolEnabled() })

    private fun readMoneyPoolEnabled(): Boolean? =
        try {
            moneyPoolService.isEnabled()
        } catch (e: DataAccessException) {
            log.warn("Reading the money pool switch for /api/auth/me failed; reporting it as unknown", e)
            null
        }

    private fun describe(user: User, activeTeamId: TeamId?): AuthenticatedUser {
        val teams = authService.findTeamsFor(user.id)
        val actAs = actAsService.current()
        val activeTeam = actAs?.team ?: activeTeamId?.let { id -> teams.firstOrNull { it.id == id } }
        return AuthenticatedUser(
            id = user.id.produce(),
            email = user.email.produce(),
            displayName = user.displayName.value,
            role = activeTeam?.let { authService.findRoleIn(it.id, user.id)?.produce() }
                ?: actAs?.let { Role.ADMIN.produce() },
            teams = teams.map { it.produce() },
            activeTeam = activeTeam?.produce(),
            isPlatformAdmin = authService.isPlatformAdmin(user.id),
            actAs = actAs?.produce(),
            personalPhotoVersion = photoService.personalPhotoVersion(user.id),
            moneyPoolEnabled = null,
            language = accountService.languageOf(user.id)?.produce(),
            passkeyCount = accountService.passkeyCountOf(user.id).toLong(),
        )
    }
}

internal fun TeamSummary.produce() = TeamRef(id = id.produce(), name = name.value, slug = slug.value)

internal fun String.consumeUserId(): UserId = UserId(UUID.fromString(this))

internal fun UserId.produce(): String = value.toString()

private fun String.consumeEmail(): Email = Email(this)

private fun Email.produce(): String = value

private fun InviteOutcome.produce(): String = when (this) {
    InviteOutcome.JOINED -> "JOINED"
    InviteOutcome.UNAVAILABLE -> "UNAVAILABLE"
}
