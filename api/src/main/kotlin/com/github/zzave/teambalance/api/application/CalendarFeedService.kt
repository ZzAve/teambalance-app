package com.github.zzave.teambalance.api.application

import com.github.zzave.teambalance.api.domain.model.AttendanceState
import com.github.zzave.teambalance.api.domain.model.CalendarLink
import com.github.zzave.teambalance.api.domain.model.CalendarLinkOptions
import com.github.zzave.teambalance.api.domain.model.Event
import com.github.zzave.teambalance.api.domain.model.RefreshCadence
import com.github.zzave.teambalance.api.domain.model.Slug
import com.github.zzave.teambalance.api.domain.model.TeamSummary
import com.github.zzave.teambalance.api.domain.port.AttendanceRepository
import com.github.zzave.teambalance.api.domain.port.CalendarLinkRepository
import com.github.zzave.teambalance.api.domain.port.EventRepository
import com.github.zzave.teambalance.api.domain.port.TeamMemberRepository
import com.github.zzave.teambalance.api.domain.port.TeamRepository
import java.time.Clock
import java.time.Duration
import java.time.Instant

/** One event as the subscriber's calendar will show it: the event, and *their* answer to it. */
data class CalendarFeedEntry(val event: Event, val state: AttendanceState)

data class CalendarFeed(
    val team: TeamSummary,
    val entries: List<CalendarFeedEntry>,
    val refresh: RefreshCadence,
    val options: CalendarLinkOptions,
)

/**
 * Nothing here trusts the caller beyond the token. Team, link, liveness and *current* membership are
 * each re-established per request, and every failure among them returns the same `null` — which the
 * controller turns into the same 404 — so the feed cannot be used to learn whether a team, a slug or a
 * token exists.
 */
class CalendarFeedService(
    private val teamRepository: TeamRepository,
    private val teamMemberRepository: TeamMemberRepository,
    private val calendarLinkRepository: CalendarLinkRepository,
    private val eventRepository: EventRepository,
    private val attendanceRepository: AttendanceRepository,
    private val tokens: CalendarLinkTokens,
    private val clock: Clock,
) {
    /**
     * The feed [presentedToken] names under [slug], or null if it names none.
     */
    fun feed(slug: Slug, presentedToken: String): CalendarFeed? {
        val now = clock.instant()
        val team = teamRepository.findBySlug(slug) ?: return null
        return subscribedLink(team, presentedToken, now)?.let { link ->
            val entries = entriesFor(link, now)
            CalendarFeed(
                team = team,
                entries = entries.filter { link.options.includes(it.event.eventType.id, it.state) },
                refresh = RefreshCadence.before(nextStart(entries, now), now),
                options = link.options,
            )
        }
    }

    private fun subscribedLink(team: TeamSummary, presentedToken: String, now: Instant): CalendarLink? =
        calendarLinkRepository.findByTokenHash(tokens.hash(presentedToken))
            ?.takeIf { it.isLiveAt(now) }
            ?.takeIf { teamMemberRepository.findRole(team.id, it.userId) != null }

    private fun entriesFor(link: CalendarLink, now: Instant): List<CalendarFeedEntry> {
        val events = eventRepository.findUpcoming(now.minus(HISTORY_WINDOW))
        val states = attendanceRepository.findByUserIdAndEventIds(link.userId, events.map { it.id })
            .associate { it.eventId to it.state }
        return events.map { CalendarFeedEntry(it, states[it.id] ?: AttendanceState.NOT_RESPONDED) }
    }

    private fun nextStart(entries: List<CalendarFeedEntry>, now: Instant): Instant? =
        entries.map { it.event.startTime }.filter { it.isAfter(now) }.minOrNull()

    private companion object {
        val HISTORY_WINDOW: Duration = Duration.ofDays(30)
    }
}
