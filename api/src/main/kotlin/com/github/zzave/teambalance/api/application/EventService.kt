package com.github.zzave.teambalance.api.application

import com.github.zzave.teambalance.api.domain.exception.EmptyRecurrenceException
import com.github.zzave.teambalance.api.domain.exception.EventTypeArchivedException
import com.github.zzave.teambalance.api.domain.exception.EventTypeNotFoundException
import com.github.zzave.teambalance.api.domain.exception.RecurrenceExceedsCapException
import com.github.zzave.teambalance.api.domain.model.Event
import com.github.zzave.teambalance.api.domain.model.EventDescription
import com.github.zzave.teambalance.api.domain.model.EventEdit
import com.github.zzave.teambalance.api.domain.model.EventId
import com.github.zzave.teambalance.api.domain.model.EventLocation
import com.github.zzave.teambalance.api.domain.model.EventTitle
import com.github.zzave.teambalance.api.domain.model.EventTypeId
import com.github.zzave.teambalance.api.domain.model.EventReference
import com.github.zzave.teambalance.api.domain.model.EventSeriesScope
import com.github.zzave.teambalance.api.domain.model.OccurrenceSchedule
import com.github.zzave.teambalance.api.domain.model.Recurrence
import com.github.zzave.teambalance.api.domain.model.RosterRequirement
import com.github.zzave.teambalance.api.domain.model.SeasonPolicy
import com.github.zzave.teambalance.api.domain.model.SeriesModification
import com.github.zzave.teambalance.api.domain.model.TeamId
import com.github.zzave.teambalance.api.domain.model.UserId
import com.github.zzave.teambalance.api.domain.port.EventRepository
import com.github.zzave.teambalance.api.domain.port.EventTypeRepository
import com.github.zzave.teambalance.api.domain.port.PositionRepository
import com.github.zzave.teambalance.api.domain.port.SeasonRepository
import org.slf4j.LoggerFactory
import java.time.Clock
import java.time.Duration
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.util.UUID

/**
 * Transactionality belongs to the adapter: one call to a port method is one transaction. Where a use
 * case must write several rows as a unit it makes ONE call carrying all of them
 * ([EventRepository.saveAll], [EventRepository.updateAll], [EventRepository.deleteAllById]) — the
 * batch is the unit of atomicity, and every multi-row write here touches a single port, so nothing
 * needs a transaction spanning several calls.
 */
class EventService(
    private val eventRepository: EventRepository,
    private val eventTypeRepository: EventTypeRepository,
    private val seasonRepository: SeasonRepository,
    private val positionRepository: PositionRepository,
    private val authorizationService: AuthorizationService,
    private val clock: Clock,
) {
    private val log = LoggerFactory.getLogger(EventService::class.java)

    companion object {
        val GRACE_PERIOD: Duration = Duration.ofHours(6)

        const val MAX_DURATION_MINUTES: Long = 24 * 60

        /**
         * Truncation drops the OLDEST events, since the ordering is newest-first. Future events are
         * the newest of all, so Bulk Attend (future-only, ADR-0020) can never lose a row to it.
         */
        const val EVENT_HISTORY_CAP: Int = 500
    }

    fun getUpcomingEvents(): List<Event> = eventRepository.findUpcoming(clock.instant().minus(GRACE_PERIOD))

    /**
     * One row beyond the cap is asked for, which is what tells "exactly at the cap" from "over it"
     * without a second `count()`. [teamId] is here for the warning and nothing else: the tenant is
     * already bound by the time this runs, but a log line that cannot name the team is no signal.
     */
    fun getAllEvents(teamId: TeamId): List<Event> {
        val events = eventRepository.findMostRecent(EVENT_HISTORY_CAP + 1)
        if (events.size <= EVENT_HISTORY_CAP) return events
        log.warn(
            "Team {} has more than {} events; returning the {} most recent and dropping older history",
            teamId,
            EVENT_HISTORY_CAP,
            EVENT_HISTORY_CAP,
        )
        return events.take(EVENT_HISTORY_CAP)
    }

    fun getEvent(id: EventId): Event? = eventRepository.findById(id)

    // No attendance rows are seeded here: the summary and roster are derived from current team
    // membership at read time (see AttendanceService), so a member's absence of a row simply reads
    // as NOT_RESPONDED. A response then upserts their row (AttendanceService.setAttendance).
    fun createEvent(callerId: UserId, teamId: TeamId, potential: PotentialEvent): Event {
        authorizationService.requireAdmin(callerId, teamId)
        val eventType = eventTypeRepository.findById(potential.eventTypeId)
            ?: throw EventTypeNotFoundException(potential.eventTypeId)
        if (eventType.archived) throw EventTypeArchivedException(eventType.id)

        requireKnownPositions(potential.rosterOverride)

        seasonPolicy().requireCreatable(potential.startTime)

        return eventRepository.save(
            Event(
                id = EventId.random(),
                eventType = eventType,
                title = potential.title,
                description = potential.description,
                startTime = potential.startTime,
                endTime = potential.endTime,
                location = potential.location,
                references = potential.references,
                recurringGroup = potential.recurringGroup,
                createdBy = authorizationService.actorId(callerId, teamId),
                createdAt = clock.instant(),
                rosterOverride = potential.rosterOverride,
            ),
        )
    }

    /**
     * Each occurrence's start is resolved from its calendar date + [timeOfDay] in the team's civil
     * zone (the clock's zone), so a training keeps its wall-clock time across a DST change; the end
     * is that start plus [durationMinutes]. Every generated start must fall within the configured
     * season, and the batch is capped at [Recurrence.MAX_OCCURRENCES].
     *
     * The occurrences are handed to the repository in one `saveAll`, so the whole batch commits or
     * nothing does.
     */
    fun createRecurringEvents(
        callerId: UserId,
        teamId: TeamId,
        eventTypeId: EventTypeId,
        title: EventTitle,
        description: EventDescription?,
        location: EventLocation?,
        timeOfDay: LocalTime,
        durationMinutes: Long,
        references: List<EventReference>,
        recurrence: Recurrence,
    ): RecurringEventSeries {
        authorizationService.requireAdmin(callerId, teamId)
        require(durationMinutes in 1..MAX_DURATION_MINUTES) {
            "durationMinutes must be between 1 and $MAX_DURATION_MINUTES"
        }
        val eventType = eventTypeRepository.findById(eventTypeId)
            ?: throw EventTypeNotFoundException(eventTypeId)
        if (eventType.archived) throw EventTypeArchivedException(eventType.id)

        val dates = generateBoundedDates(recurrence)
        seasonPolicy().requireAllCreatable(dates)

        val recurringGroup = UUID.randomUUID()

        val createdBy = authorizationService.actorId(callerId, teamId)
        val events = eventRepository.saveAll(
            dates.map { date ->
                val startTime = OccurrenceSchedule.startInstant(date, timeOfDay, clock.zone)
                Event(
                    id = EventId.random(),
                    eventType = eventType,
                    title = title,
                    description = description,
                    startTime = startTime,
                    endTime = OccurrenceSchedule.endInstant(startTime, durationMinutes),
                    location = location,
                    references = references,
                    recurringGroup = recurringGroup,
                    createdBy = createdBy,
                    createdAt = clock.instant(),
                )
            },
        )

        return RecurringEventSeries(recurringGroup = recurringGroup, events = events)
    }

    private fun generateBoundedDates(recurrence: Recurrence): List<LocalDate> {
        val dates = recurrence.occurrences()
        if (dates.isEmpty()) throw EmptyRecurrenceException()
        if (dates.size > Recurrence.MAX_OCCURRENCES) {
            throw RecurrenceExceedsCapException(Recurrence.MAX_OCCURRENCES)
        }
        return dates
    }

    /**
     * Season validation still fires, and grandfathers unchanged starts: only occurrences whose start
     * actually moves are checked, so an occurrence already outside a shrunk window stays editable
     * (e.g. an ALL edit that changes only the title touches no start and is never rejected).
     *
     * The whole reassignment is persisted in one `updateAll`, so it commits or nothing does; when an
     * occurrence was deleted meanwhile it throws `EventNotFoundException` and writes nothing.
     */
    fun updateEvent(
        callerId: UserId,
        teamId: TeamId,
        id: EventId,
        scope: EventSeriesScope,
        eventTypeId: EventTypeId,
        title: EventTitle,
        description: EventDescription?,
        startTime: Instant,
        endTime: Instant,
        location: EventLocation?,
        references: List<EventReference> = emptyList(),
        rosterOverride: RosterRequirement? = null,
    ): List<Event>? {
        authorizationService.requireAdmin(callerId, teamId)
        val target = eventRepository.findById(id) ?: return null
        val eventType = eventTypeRepository.findById(eventTypeId)
            ?: throw EventTypeNotFoundException(eventTypeId)
        if (eventType.archived && eventType.id != target.eventType.id) throw EventTypeArchivedException(eventType.id)
        requireKnownPositions(rosterOverride)

        val series = seriesOf(target)
        // Replace-semantics (ADR-0016): the incoming list is the new full set of references.
        val plan = SeriesModification.planEdit(
            series = series,
            targetId = id,
            scope = scope,
            edit = EventEdit(
                eventType = eventType,
                title = title,
                description = description,
                location = location,
                references = references,
                startTime = startTime,
                endTime = endTime,
                rosterOverride = rosterOverride,
            ),
            newTailGroup = UUID.randomUUID(),
            zone = clock.zone,
        )

        val originalStarts = series.associate { it.id to it.startTime }
        seasonPolicy().requireEditable(plan, originalStarts)

        eventRepository.updateAll(plan.revisedAt(clock.instant()))
        return plan.edited.sortedBy { it.startTime }
    }

    /**
     * Deletes the occurrences in [scope] over the target's series (ADR-0014, Decision 4). A delete
     * **never splits** — survivors keep their group untouched. Returns false when [id] is unknown.
     * The whole set is removed in one `deleteAllById`, so it commits or nothing does.
     */
    fun deleteEvent(callerId: UserId, teamId: TeamId, id: EventId, scope: EventSeriesScope): Boolean {
        authorizationService.requireAdmin(callerId, teamId)
        val target = eventRepository.findById(id) ?: return false
        eventRepository.deleteAllById(SeriesModification.planDelete(seriesOf(target), id, scope))
        return true
    }

    /**
     * Since ADR-0026 this is **not** what keeps the data honest — `event_position_targets.position_id`
     * is a real foreign key now that positions are tenant rows, so an unknown id cannot be stored
     * whatever this method does. What it still buys is the *answer*: the contract declares
     * `400 UNKNOWN_ROSTER_POSITION` for a bad id, and without the check the constraint would surface
     * as a 500 that the client cannot tell from a server fault.
     */
    private fun requireKnownPositions(requirement: RosterRequirement?) {
        if (requirement?.positionTargets.isNullOrEmpty()) return
        requirement.requireKnownPositions(positionRepository.list().map { it.id }.toSet())
    }

    private fun seriesOf(event: Event): List<Event> =
        event.recurringGroup?.let { eventRepository.findByRecurringGroup(it) } ?: listOf(event)

    private fun seasonPolicy(): SeasonPolicy = SeasonPolicy(seasonRepository.get(), clock.zone)
}
