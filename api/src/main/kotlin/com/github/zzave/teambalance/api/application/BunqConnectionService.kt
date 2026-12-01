package com.github.zzave.teambalance.api.application

import com.github.zzave.teambalance.api.domain.exception.BunqConnectDisabledException
import com.github.zzave.teambalance.api.domain.exception.BunqConnectionChangedException
import com.github.zzave.teambalance.api.domain.exception.BunqGrantRejectedException
import com.github.zzave.teambalance.api.domain.exception.BunqNotConnectedException
import com.github.zzave.teambalance.api.domain.exception.DemoBunqConnectionLockedException
import com.github.zzave.teambalance.api.domain.exception.UnknownBunqAccountException
import com.github.zzave.teambalance.api.domain.model.BunqAccountId
import com.github.zzave.teambalance.api.domain.model.BunqAccounts
import com.github.zzave.teambalance.api.domain.model.BunqAuthorizationCode
import com.github.zzave.teambalance.api.domain.model.BunqConnection
import com.github.zzave.teambalance.api.domain.model.BunqGrant
import com.github.zzave.teambalance.api.domain.model.BunqOAuthState
import com.github.zzave.teambalance.api.domain.model.Slug
import com.github.zzave.teambalance.api.domain.model.TeamId
import com.github.zzave.teambalance.api.domain.model.TenantRouting
import com.github.zzave.teambalance.api.domain.model.TokenHash
import com.github.zzave.teambalance.api.domain.model.UserId
import com.github.zzave.teambalance.api.domain.port.BunqConnectionRepository
import com.github.zzave.teambalance.api.domain.port.BunqGateway
import com.github.zzave.teambalance.api.domain.port.BunqOAuthStateRepository
import com.github.zzave.teambalance.api.domain.port.MoneyPoolCacheGateway
import com.github.zzave.teambalance.api.domain.port.TeamMemberRepository
import com.github.zzave.teambalance.api.domain.port.TeamRepository
import com.github.zzave.teambalance.api.domain.port.TenantScopeGateway
import org.slf4j.LoggerFactory
import java.security.SecureRandom
import java.time.Clock
import java.time.Duration
import java.util.Base64
import java.util.UUID

enum class BunqConnectResult { CONNECTED, DECLINED, FAILED }

/** What the callback did, and the team it concerned if the `state` named one. */
data class BunqConnectOutcome(val result: BunqConnectResult, val teamSlug: Slug?)

data class BunqConnectionStatus(val connectAvailable: Boolean, val connected: Boolean, val accountPicked: Boolean)

class BunqConnectConfig(val grantSeal: BunqGrantSeal, val callbackUrl: String)

/**
 * How a team Admin connects the team's Bunq account through OAuth and chooses which account the money
 * pool reads (ADR-0042). Everything except [complete] is Admin-only; act-as counts as Admin.
 * [connectConfig] is null when connecting is switched off, which leaves [listAccounts] and
 * [pickAccount] without the cipher they need to open the stored grant.
 */
@Suppress("LongParameterList", "TooManyFunctions")
class BunqConnectionService(
    private val connectionRepository: BunqConnectionRepository,
    private val stateRepository: BunqOAuthStateRepository,
    private val bunqGateway: BunqGateway,
    private val tenantScopeGateway: TenantScopeGateway,
    private val teamRepository: TeamRepository,
    private val teamMemberRepository: TeamMemberRepository,
    private val actAsService: ActAsService,
    private val authorizationService: AuthorizationService,
    private val clock: Clock,
    private val connectConfig: BunqConnectConfig?,
    private val moneyPoolCache: MoneyPoolCacheGateway,
    private val demoTeam: TeamId? = null,
) {
    companion object {
        /** Where Bunq sends the browser back to; the API's own origin is prefixed by the composition root. */
        const val CALLBACK_PATH = "/api/bunq/oauth/callback"

        private const val ACCESS_DENIED = "access_denied"
        private val STATE_TTL: Duration = Duration.ofMinutes(10)
        private val STATE_RETENTION: Duration = Duration.ofDays(1)
        private const val STATE_BYTE_LENGTH = 32
        private val secureRandom = SecureRandom()
        private val log = LoggerFactory.getLogger(BunqConnectionService::class.java)
    }

    fun status(callerId: UserId, teamId: TeamId): BunqConnectionStatus {
        authorizationService.requireAdmin(callerId, teamId)
        val connection = connectionRepository.find()
        return BunqConnectionStatus(
            connectAvailable = connectConfig != null,
            connected = connection != null,
            accountPicked = connection?.accountId != null,
        )
    }

    /** The Bunq page where the Admin approves. Allowed while connected: the new grant replaces the old. */
    fun start(callerId: UserId, teamId: TeamId): String {
        val config = connectConfig ?: throw BunqConnectDisabledException()
        authorizationService.requireAdmin(callerId, teamId)
        val now = clock.instant()
        stateRepository.deleteExpiredBefore(now.minus(STATE_RETENTION))
        val state = generateState()
        stateRepository.save(
            BunqOAuthState(
                id = UUID.randomUUID(),
                tokenHash = hash(state),
                teamId = teamId,
                adminUserId = callerId,
                expiresAt = now.plus(STATE_TTL),
                usedAt = null,
                createdAt = now,
            ),
        )
        return bunqGateway.authorizationUrl(state, config.callbackUrl)
    }

    /**
     * Finishes a connection from what Bunq put on the callback. [sessionUser] is the signed-in user of
     * the browser and must be the Admin who started the flow.
     * Nothing is connected once connecting has been switched off, whenever the state was minted.
     *
     * Every refusal is a [BunqConnectResult.FAILED] outcome, never an exception, and an unknown,
     * expired or already used state is not told apart from the others.
     */
    fun complete(state: String?, code: String?, error: String?, sessionUser: UserId?): BunqConnectOutcome =
        guarded(teamId = null, teamSlug = null) {
            val pending = state?.let { stateRepository.findByTokenHash(hash(it)) } ?: return@guarded failed(null)
            val teamSlug = teamRepository.findById(pending.teamId)?.slug
            guarded(pending.teamId, teamSlug) {
                val routing = if (connectConfig != null && spend(pending)) routingForAdmin(pending, sessionUser) else null
                when {
                    connectConfig == null || routing == null -> failed(teamSlug)
                    error == ACCESS_DENIED -> BunqConnectOutcome(BunqConnectResult.DECLINED, teamSlug)
                    error != null || code == null -> failed(teamSlug)
                    else -> connect(connectConfig, pending, BunqAuthorizationCode(code), routing, teamSlug)
                }
            }
        }

    @Suppress("TooGenericExceptionCaught")
    private inline fun guarded(teamId: TeamId?, teamSlug: Slug?, block: () -> BunqConnectOutcome): BunqConnectOutcome =
        try {
            block()
        } catch (e: Exception) {
            log.warn("Completing the Bunq connection for team $teamId failed: ${e.javaClass.simpleName}")
            failed(teamSlug)
        }

    fun listAccounts(callerId: UserId, teamId: TeamId): BunqAccounts {
        authorizationService.requireAdmin(callerId, teamId)
        val connection = connectedOrThrow()
        return BunqAccounts(accountsOf(connection, teamId), connection.accountId)
    }

    fun pickAccount(callerId: UserId, teamId: TeamId, accountId: BunqAccountId) {
        authorizationService.requireAdmin(callerId, teamId)
        val connection = connectedOrThrow()
        if (accountsOf(connection, teamId).none { it.id == accountId }) {
            throw UnknownBunqAccountException(accountId)
        }
        if (!connectionRepository.pickAccount(accountId, ifGrant = connection.grant)) throw BunqConnectionChangedException()
        moneyPoolCache.evict(teamId)
    }

    /** Deletes the stored grant and the pick. Needs no cipher, so it also works while connecting is switched off. */
    fun disconnect(callerId: UserId, teamId: TeamId) {
        authorizationService.requireAdmin(callerId, teamId)
        if (teamId == demoTeam) throw DemoBunqConnectionLockedException()
        connectionRepository.delete()
        moneyPoolCache.evict(teamId)
    }

    private fun spend(pending: BunqOAuthState): Boolean {
        val now = clock.instant()
        return pending.usedAt == null && pending.expiresAt.isAfter(now) && stateRepository.consume(pending.id, now)
    }

    private fun routingForAdmin(pending: BunqOAuthState, sessionUser: UserId?): TenantRouting? =
        pending.takeIf { sessionUser == it.adminUserId }
            ?.takeIf { authorizationService.isAdmin(it.adminUserId, it.teamId) }
            ?.let {
                teamMemberRepository.findTenantRouting(it.teamId, it.adminUserId)
                    ?: (actAsService.resolve(it.adminUserId) as? ActAsResolution.Active)
                        ?.routing?.takeIf { routing -> routing.teamId == it.teamId }
            }

    @Suppress("TooGenericExceptionCaught")
    private fun connect(
        config: BunqConnectConfig,
        pending: BunqOAuthState,
        code: BunqAuthorizationCode,
        routing: TenantRouting,
        teamSlug: Slug?,
    ): BunqConnectOutcome {
        return try {
            val grant = bunqGateway.exchangeCode(code, config.callbackUrl)
            val accounts = bunqGateway.listAccounts(grant)
            val now = clock.instant()
            tenantScopeGateway.within(routing) {
                val kept = connectionRepository.find()?.accountId?.takeIf { picked -> accounts.any { it.id == picked } }
                connectionRepository.save(
                    BunqConnection(
                        accountId = kept,
                        grant = config.grantSeal.seal(grant, pending.teamId),
                        connectedBy = pending.adminUserId,
                        connectedAt = now,
                    ),
                )
                moneyPoolCache.evict(pending.teamId)
            }
            BunqConnectOutcome(BunqConnectResult.CONNECTED, teamSlug)
        } catch (e: Exception) {
            // Class name only: a client's exception message may carry the code or the token.
            log.warn("Connecting Bunq for team ${pending.teamId} failed: ${e.javaClass.simpleName}")
            failed(teamSlug)
        }
    }

    private fun connectedOrThrow(): BunqConnection = connectionRepository.find() ?: throw BunqNotConnectedException()

    private fun accountsOf(connection: BunqConnection, teamId: TeamId) =
        try {
            bunqGateway.listAccounts(grantOf(connection, teamId))
        } catch (e: BunqGrantRejectedException) {
            moneyPoolCache.evict(teamId)
            throw e
        }

    private fun grantOf(connection: BunqConnection, teamId: TeamId): BunqGrant {
        val config = connectConfig ?: throw BunqConnectDisabledException()
        return config.grantSeal.open(connection.grant, teamId) ?: throw BunqGrantRejectedException()
    }

    private fun failed(teamSlug: Slug?) = BunqConnectOutcome(BunqConnectResult.FAILED, teamSlug)

    private fun generateState(): String {
        val bytes = ByteArray(STATE_BYTE_LENGTH)
        secureRandom.nextBytes(bytes)
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes)
    }

    private fun hash(state: String): TokenHash = TokenHash.unsalted(state)
}
