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

        const val EVENT_HISTORY_CAP: Int = 500
    }

    fun getUpcomingEvents(): List<Event> = eventRepository.findUpcoming(clock.instant().minus(GRACE_PERIOD))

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
                createdBy = callerId,
                createdAt = clock.instant(),
                rosterOverride = potential.rosterOverride,
            ),
        )
    }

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
                    createdBy = callerId,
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

        eventRepository.saveAll(plan.revisedAt(clock.instant()))
        return plan.edited.sortedBy { it.startTime }
    }

    fun deleteEvent(callerId: UserId, teamId: TeamId, id: EventId, scope: EventSeriesScope): Boolean {
        authorizationService.requireAdmin(callerId, teamId)
        val target = eventRepository.findById(id) ?: return false
        eventRepository.deleteAllById(SeriesModification.planDelete(seriesOf(target), id, scope))
        return true
    }

    private fun requireKnownPositions(requirement: RosterRequirement?) {
        if (requirement?.positionTargets.isNullOrEmpty()) return
        requirement.requireKnownPositions(positionRepository.list().map { it.id }.toSet())
    }

    private fun seriesOf(event: Event): List<Event> =
        event.recurringGroup?.let { eventRepository.findByRecurringGroup(it) } ?: listOf(event)

    private fun seasonPolicy(): SeasonPolicy = SeasonPolicy(seasonRepository.get(), clock.zone)
}
