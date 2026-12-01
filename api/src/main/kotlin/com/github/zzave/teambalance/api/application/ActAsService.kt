package com.github.zzave.teambalance.api.application

import com.github.zzave.teambalance.api.domain.exception.PlatformAdminHasMembershipException
import com.github.zzave.teambalance.api.domain.exception.TeamNotFoundException
import com.github.zzave.teambalance.api.domain.model.ActAs
import com.github.zzave.teambalance.api.domain.model.TeamId
import com.github.zzave.teambalance.api.domain.model.TeamSummary
import com.github.zzave.teambalance.api.domain.model.TenantRouting
import com.github.zzave.teambalance.api.domain.model.UserId
import com.github.zzave.teambalance.api.domain.port.ActAsGateway
import com.github.zzave.teambalance.api.domain.port.ActAsRepository
import com.github.zzave.teambalance.api.domain.port.PlatformAdminGateway
import com.github.zzave.teambalance.api.domain.port.TeamRepository
import com.github.zzave.teambalance.api.domain.port.TenantRoutingGateway
import java.time.Clock
import java.time.Instant

class ActAsService(
    private val platformAdminGateway: PlatformAdminGateway,
    private val actAsRepository: ActAsRepository,
    private val actAsGateway: ActAsGateway,
    private val teamRepository: TeamRepository,
    private val tenantRoutingGateway: TenantRoutingGateway,
    private val clock: Clock,
) {
    fun teamsToEnter(userId: UserId): List<TeamSummary> {
        platformAdminGateway.requirePlatformAdmin(userId.value)
        return teamRepository.findAll()
    }

    /**
     * Entering a second team closes the first: one open grant per Platform Admin, so the banner can
     * never name a team the caller has already left.
     */
    fun enter(userId: UserId, teamId: TeamId): EnteredActAs {
        platformAdminGateway.requirePlatformAdmin(userId.value)
        requireTeamless(userId)
        val routing = teamRepository.findTenantRoutingUnchecked(teamId) ?: throw TeamNotFoundException(teamId)
        val team = teamRepository.findById(teamId) ?: throw TeamNotFoundException(teamId)
        val now = clock.instant()
        close(userId, now)
        val grant = ActAs.enter(userId = userId, teamId = teamId, now = now)
        actAsRepository.save(grant)
        tenantRoutingGateway.clearRouting()
        tenantRoutingGateway.pinRouting(routing)
        return EnteredActAs(grant, team)
    }

    private fun requireTeamless(userId: UserId) {
        if (teamRepository.findTeamsOf(userId.value).isNotEmpty()) throw PlatformAdminHasMembershipException(userId)
    }

    fun current(): EnteredActAs? =
        actAsGateway.current()?.let { grant ->
            teamRepository.findById(grant.teamId)?.let { EnteredActAs(grant, it) }
        }

    fun exit(userId: UserId) {
        close(userId, clock.instant())
        tenantRoutingGateway.clearRouting()
    }

    /**
     * The per-request check. Slides the box on activity, so act-as survives work and not idleness.
     */
    fun resolve(userId: UserId): ActAsResolution {
        val open = actAsRepository.findOpenFor(userId) ?: return ActAsResolution.None
        return carry(open, clock.instant()) ?: ActAsResolution.Lapsed(open)
    }

    private fun carry(grant: ActAs, now: Instant): ActAsResolution.Active? =
        grant.takeIf { it.isActiveAt(now) }
            ?.let { teamRepository.findTenantRoutingUnchecked(it.teamId) }
            ?.let { ActAsResolution.Active(grant.slidTo(now).also(actAsRepository::save), it) }

    /** The team-visible **Act-as Record** for [teamId], newest first. Authorization is the caller's. */
    fun recordsFor(teamId: TeamId): List<ActAs> = actAsRepository.findForTeam(teamId)

    private fun close(userId: UserId, now: Instant) {
        actAsRepository.findOpenFor(userId)?.let {
            actAsRepository.save(it.copy(exitedAt = if (it.isActiveAt(now)) now else it.lastActiveAt))
        }
    }
}

data class EnteredActAs(val actAs: ActAs, val team: TeamSummary)

sealed interface ActAsResolution {
    /** An entered, unexpired grant. [routing] is where its work lands. */
    data class Active(val actAs: ActAs, val routing: TenantRouting) : ActAsResolution

    /** Entered, then ran out. Resolves to no tenant, and reports `ACT_AS_EXPIRED`. */
    data class Lapsed(val actAs: ActAs) : ActAsResolution

    data object None : ActAsResolution
}
