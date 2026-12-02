package com.github.zzave.teambalance.api.application

import com.github.zzave.teambalance.api.domain.exception.MatchFeedUnavailableException
import com.github.zzave.teambalance.api.domain.exception.UnknownFeedTeamException
import com.github.zzave.teambalance.api.domain.model.EventId
import com.github.zzave.teambalance.api.domain.model.EventSeriesScope
import com.github.zzave.teambalance.api.domain.model.MatchFeedComparison
import com.github.zzave.teambalance.api.domain.model.MatchFeedFindings
import com.github.zzave.teambalance.api.domain.model.MatchFeedSettings
import com.github.zzave.teambalance.api.domain.model.NevoboFeedUrl
import com.github.zzave.teambalance.api.domain.model.NevoboTeamName
import com.github.zzave.teambalance.api.domain.model.TeamId
import com.github.zzave.teambalance.api.domain.model.UserId
import com.github.zzave.teambalance.api.domain.port.EventRepository
import com.github.zzave.teambalance.api.domain.port.MatchFeedGateway
import com.github.zzave.teambalance.api.domain.port.MatchFeedRepository
import org.slf4j.LoggerFactory
import java.time.Clock
import java.time.Duration

data class MatchFeedStatus(val settings: MatchFeedSettings, val findings: MatchFeedFindings)

class MatchFeedService(
    private val repository: MatchFeedRepository,
    private val gateway: MatchFeedGateway,
    private val eventRepository: EventRepository,
    private val eventService: EventService,
    private val attendanceService: AttendanceService,
    private val authorizationService: AuthorizationService,
    private val clock: Clock,
    private val checkInterval: Duration,
) {
    private val log = LoggerFactory.getLogger(MatchFeedService::class.java)

    fun teamsInFeed(callerId: UserId, teamId: TeamId, url: NevoboFeedUrl): List<String> {
        authorizationService.requireAdmin(callerId, teamId)
        return gateway.fetch(url).flatMap { listOf(it.homeTeam.value, it.awayTeam.value) }.distinct().sorted()
    }

    fun configure(callerId: UserId, teamId: TeamId, url: NevoboFeedUrl, teamName: NevoboTeamName): MatchFeedStatus {
        authorizationService.requireAdmin(callerId, teamId)
        val matches = gateway.fetch(url)
        if (matches.none { it.involves(teamName) }) throw UnknownFeedTeamException(teamName.value)
        repository.save(url, teamName, matches, clock.instant())
        return statusOf(repository.find()!!)
    }

    fun remove(callerId: UserId, teamId: TeamId) {
        authorizationService.requireAdmin(callerId, teamId)
        repository.delete()
    }

    fun status(callerId: UserId, teamId: TeamId): MatchFeedStatus? {
        authorizationService.requireAdmin(callerId, teamId)
        return repository.find()?.let(::statusOf)
    }

    fun apply(callerId: UserId, teamId: TeamId, eventId: EventId, resetResponses: Boolean): MatchFeedStatus? {
        authorizationService.requireAdmin(callerId, teamId)
        val settings = repository.find()
        val mismatch = settings?.let(::statusOf)?.findings?.mismatches?.firstOrNull { it.event.id == eventId }
        if (settings == null || mismatch == null) return null
        val corrected = mismatch.corrected()
        eventService.updateEvent(
            callerId = callerId,
            teamId = teamId,
            id = eventId,
            scope = EventSeriesScope.THIS,
            eventTypeId = corrected.eventType.id,
            title = corrected.title,
            description = corrected.description,
            startTime = corrected.startTime,
            endTime = corrected.endTime,
            location = corrected.location,
            references = corrected.references,
            rosterOverride = corrected.rosterOverride,
        )
        if (resetResponses) attendanceService.resetAttendance(callerId, teamId, eventId)
        return statusOf(settings)
    }

    /**
     * Reads the current team's feed again when its last check is older than [checkInterval]. Runs in the
     * team's tenant, without a caller: the scheduler calls it for every team.
     */
    fun checkIfDue() {
        val now = clock.instant()
        if (!repository.claimCheck(now, dueBefore = now.minus(checkInterval))) return
        val settings = repository.find() ?: return
        try {
            repository.recordSuccess(settings.url, gateway.fetch(settings.url))
        } catch (e: MatchFeedUnavailableException) {
            log.warn("Match feed check failed for {}: {}", settings.url.value, e.message)
            repository.recordFailure(settings.url)
        }
    }

    private fun statusOf(settings: MatchFeedSettings): MatchFeedStatus {
        val now = clock.instant()
        val findings = MatchFeedComparison.compare(
            matches = repository.matches(),
            team = settings.teamName,
            poule = settings.url.poule,
            events = eventRepository.findUpcoming(now.minus(Duration.ofDays(1))),
            zone = clock.zone,
            now = now,
        )
        return MatchFeedStatus(settings, findings)
    }
}
