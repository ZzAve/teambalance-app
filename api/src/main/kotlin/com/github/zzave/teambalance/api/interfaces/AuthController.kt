package com.github.zzave.teambalance.api.interfaces

import com.github.zzave.teambalance.api.application.AccountService
import com.github.zzave.teambalance.api.application.ActAsService
import com.github.zzave.teambalance.api.application.AuthService
import com.github.zzave.teambalance.api.application.AuthorizationService
import com.github.zzave.teambalance.api.application.InviteOutcome
import com.github.zzave.teambalance.api.application.MoneyPoolService
import com.github.zzave.teambalance.api.application.PhotoService
import com.github.zzave.teambalance.api.domain.model.Email
import com.github.zzave.teambalance.api.domain.model.MemberId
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
    private val authorizationService: AuthorizationService,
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
        // 404 means the invite token named no live invitation, so nothing was sent — the same
        // undistinguished refusal accept gives, which never separates unknown from expired.
        val sent = authService.requestMagicLink(
            email = request.body.email.consumeEmail(),
            inviteToken = request.body.inviteToken,
            language = request.body.language?.consume(),
        )
        return if (sent) RequestMagicLink.Response202 else RequestMagicLink.Response404
    }

    override suspend fun verifyMagicLink(request: VerifyMagicLink.Request): VerifyMagicLink.Response<*> {
        val signIn = authService.verifyMagicLink(request.body.token) ?: return VerifyMagicLink.Response401
        // Not readable from the request context: the tenant filter ran before this session existed.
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

    /**
     * `moneyPoolEnabled` lives in the Team's tenant schema, which is only on the request once a session
     * existed before it. So only `/api/auth/me` fills it; the sign-in response leaves it null and the
     * client refetches `/api/auth/me`.
     *
     * An unreadable tenant leaves it null, which the client reads as switched on, rather than failing
     * `/api/auth/me`: that would lock the user out of the whole app over one tab's setting.
     */
    private fun describeWithMoneyPool(user: AuthenticatedUser) =
        user.copy(moneyPoolEnabled = user.activeTeam?.let { readMoneyPoolEnabled() })

    private fun readMoneyPoolEnabled(): Boolean? =
        try {
            moneyPoolService.isEnabled()
        } catch (e: DataAccessException) {
            log.warn("Reading the money pool switch for /api/auth/me failed; reporting it as unknown", e)
            null
        }

    /**
     * [activeTeamId] is intersected with the memberships rather than reported as given, so the payload
     * can only ever name a Team the caller actually has. `role` is read for that same Team.
     *
     * Act-as is the one case where the Active Team is *not* a membership: a Platform Admin inside a
     * Team has an empty `teams` and is nonetheless scoped to that Team, as its ADMIN. Reporting it
     * here is what lets the frontend's one route gate handle both worlds — and it is read off the
     * grant the request pipeline already resolved, not re-derived (ADR-0024 §2).
     */
    private fun describe(user: User, activeTeamId: TeamId?): AuthenticatedUser {
        val teams = authService.findTeamsFor(user.id)
        val actAs = actAsService.current()
        val activeTeam = actAs?.team ?: activeTeamId?.let { id -> teams.firstOrNull { it.id == id } }
        return AuthenticatedUser(
            id = user.id.produce(),
            email = user.email.produce(),
            displayName = user.displayName.value,
            memberId = activeTeam?.let { authorizationService.memberIdOf(user.id, it.id)?.produce() },
            // Real membership first, synthesis second — the same precedence AuthorizationService
            // applies. A caller who somehow held both would otherwise be shown admin UI that every
            // write then refuses.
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

// The Wirespec edge for a Team's public identity; the tenant schema is deliberately absent.
internal fun TeamSummary.produce() = TeamRef(id = id.produce(), name = name.value, slug = slug.value)

internal fun String.consumeUserId(): UserId = UserId(UUID.fromString(this))

internal fun UserId.produce(): String = value.toString()

internal fun String.consumeMemberId(): MemberId = MemberId(UUID.fromString(this))

internal fun MemberId.produce(): String = value.toString()

private fun String.consumeEmail(): Email = Email(this)

private fun Email.produce(): String = value

private fun InviteOutcome.produce(): String = when (this) {
    InviteOutcome.JOINED -> "JOINED"
    InviteOutcome.UNAVAILABLE -> "UNAVAILABLE"
    InviteOutcome.ALREADY_MEMBER -> "ALREADY_MEMBER"
}
