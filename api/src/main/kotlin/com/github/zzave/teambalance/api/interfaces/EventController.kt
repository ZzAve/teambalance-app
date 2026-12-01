package com.github.zzave.teambalance.api.interfaces

import com.github.zzave.teambalance.api.application.EventResolver
import com.github.zzave.teambalance.api.application.EventService
import com.github.zzave.teambalance.api.application.PotentialEvent
import com.github.zzave.teambalance.api.application.ResolvedEvent
import com.github.zzave.teambalance.api.domain.model.EventDescription
import com.github.zzave.teambalance.api.domain.model.EventReference as DomainEventReference
import com.github.zzave.teambalance.api.domain.model.EventId
import com.github.zzave.teambalance.api.domain.model.EventLocation
import com.github.zzave.teambalance.api.domain.model.EventSeriesScope as DomainEventSeriesScope
import com.github.zzave.teambalance.api.domain.model.EventTitle
import com.github.zzave.teambalance.api.domain.model.UserId
import com.github.zzave.teambalance.api.domain.port.CurrentTeamGateway
import com.github.zzave.teambalance.api.domain.port.CurrentUserGateway
import com.github.zzave.teambalance.api.interfaces.generated.model.EventSeriesScope as GeneratedEventSeriesScope
import com.github.zzave.teambalance.api.interfaces.generated.endpoint.CreateEvent
import com.github.zzave.teambalance.api.interfaces.generated.endpoint.DeleteEvent
import com.github.zzave.teambalance.api.interfaces.generated.endpoint.GetEvent
import com.github.zzave.teambalance.api.interfaces.generated.endpoint.ListEvents
import com.github.zzave.teambalance.api.interfaces.generated.endpoint.UpdateEvent
import com.github.zzave.teambalance.api.interfaces.generated.model.DateTimestampWithTimezone
import com.github.zzave.teambalance.api.interfaces.generated.model.Event
import com.github.zzave.teambalance.api.interfaces.generated.model.EventDetail
import com.github.zzave.teambalance.api.interfaces.generated.model.EventList
import com.github.zzave.teambalance.api.interfaces.generated.model.EventTypeSummary
import com.github.zzave.teambalance.api.interfaces.generated.model.EventReference
import org.springframework.web.bind.annotation.RestController
import java.time.Instant
import java.util.UUID

@RestController
class EventController(
    private val eventService: EventService,
    private val eventResolver: EventResolver,
    private val currentUserGateway: CurrentUserGateway,
    private val currentTeamGateway: CurrentTeamGateway,
) : ListEvents.Handler,
    CreateEvent.Handler,
    GetEvent.Handler,
    UpdateEvent.Handler,
    DeleteEvent.Handler {

    override suspend fun listEvents(request: ListEvents.Request): ListEvents.Response<*> {
        val teamId = currentTeamGateway.requireCurrentTeamId()
        val viewerId = currentUserGateway.requireCurrentUserId()
        val events =
            if (request.queries.includePast) eventService.getAllEvents(teamId) else eventService.getUpcomingEvents()
        return ListEvents.Response200(
            EventList(events = eventResolver.resolveAll(teamId, events).map { it.produce(viewerId) })
        )
    }

    override suspend fun createEvent(request: CreateEvent.Request): CreateEvent.Response<*> {
        val teamId = currentTeamGateway.requireCurrentTeamId()
        val userId = currentUserGateway.requireCurrentUserId()
        val event = eventService.createEvent(
            callerId = userId,
            teamId = teamId,
            potential = request.body.consume(),
        )
        return CreateEvent.Response201(eventResolver.resolve(teamId, event).produce(userId))
    }

    override suspend fun getEvent(request: GetEvent.Request): GetEvent.Response<*> {
        val id = request.path.id.consumeEventId()
        val event = eventService.getEvent(id)
            ?: return GetEvent.Response404

        val teamId = currentTeamGateway.requireCurrentTeamId()
        val viewerId = currentUserGateway.requireCurrentUserId()
        val resolved = eventResolver.resolve(teamId, event)
        val attendance = resolved.attendance

        return GetEvent.Response200(
            EventDetail(
                id = event.id.produce(),
                eventType = event.eventType.produce(),
                title = event.title.produce(),
                description = event.description?.value,
                startTime = DateTimestampWithTimezone(event.startTime.toString()),
                endTime = DateTimestampWithTimezone(event.endTime.toString()),
                location = event.location?.value,
                references = event.references.externalize(),
                recurringGroup = event.recurringGroup?.toString(),
                attendanceSummary = attendance.summary().produce(attendance.attendingRoleBreakdown()),
                attendances = attendance.entries.map { it.produce() },
                substitutes = attendance.substitutes.map { it.produce() },
                myState = attendance.stateOf(viewerId).produce(),
                rosterOverride = event.rosterOverride?.produce(),
                roster = resolved.roster.produce(),
            )
        )
    }

    override suspend fun updateEvent(request: UpdateEvent.Request): UpdateEvent.Response<*> {
        val teamId = currentTeamGateway.requireCurrentTeamId()
        val userId = currentUserGateway.requireCurrentUserId()
        val id = request.path.id.consumeEventId()
        val req = request.body
        val events = eventService.updateEvent(
            callerId = userId,
            teamId = teamId,
            id = id,
            scope = request.queries.scope.consume(),
            eventTypeId = req.eventTypeId.consumeEventTypeId(),
            title = req.title.consumeEventTitle(),
            description = req.description?.let(::EventDescription),
            startTime = Instant.parse(req.startTime.value),
            endTime = Instant.parse(req.endTime.value),
            location = req.location?.let(::EventLocation),
            references = req.references.internalize(),
            rosterOverride = req.rosterOverride?.consume(),
        ) ?: return UpdateEvent.Response404

        return UpdateEvent.Response200(
            EventList(events = eventResolver.resolveAll(teamId, events).map { it.produce(userId) }),
        )
    }

    override suspend fun deleteEvent(request: DeleteEvent.Request): DeleteEvent.Response<*> {
        val teamId = currentTeamGateway.requireCurrentTeamId()
        val userId = currentUserGateway.requireCurrentUserId()
        val id = request.path.id.consumeEventId()
        return if (eventService.deleteEvent(callerId = userId, teamId = teamId, id = id, scope = request.queries.scope.consume())) {
            DeleteEvent.Response204
        } else {
            DeleteEvent.Response404
        }
    }
}

internal fun String.consumeEventId(): EventId = EventId(UUID.fromString(this))

internal fun EventId.produce(): String = value.toString()

internal fun String.consumeEventTitle(): EventTitle = EventTitle(this)

internal fun EventTitle.produce(): String = value

private fun GeneratedEventSeriesScope?.consume(): DomainEventSeriesScope = when (this) {
    null, GeneratedEventSeriesScope.THIS -> DomainEventSeriesScope.THIS
    GeneratedEventSeriesScope.THIS_AND_FOLLOWING -> DomainEventSeriesScope.THIS_AND_FOLLOWING
    GeneratedEventSeriesScope.ALL -> DomainEventSeriesScope.ALL
}

private fun com.github.zzave.teambalance.api.interfaces.generated.model.CreateEventRequest.consume() =
    PotentialEvent(
        eventTypeId = eventTypeId.consumeEventTypeId(),
        title = title.consumeEventTitle(),
        description = description?.let(::EventDescription),
        startTime = Instant.parse(startTime.value),
        endTime = Instant.parse(endTime.value),
        location = location?.let(::EventLocation),
        references = references.internalize(),
        rosterOverride = rosterOverride?.consume(),
    )

internal fun List<EventReference>?.internalize(): List<DomainEventReference> =
    orEmpty().map { DomainEventReference.of(title = it.title, url = it.url) }

private fun List<DomainEventReference>.externalize(): List<EventReference> =
    map { EventReference(title = it.title?.value, url = it.url.value) }

internal fun ResolvedEvent.produce(viewerId: UserId): Event =
    Event(
        id = event.id.produce(),
        eventType = event.eventType.produce(),
        title = event.title.produce(),
        description = event.description?.value,
        startTime = DateTimestampWithTimezone(event.startTime.toString()),
        endTime = DateTimestampWithTimezone(event.endTime.toString()),
        location = event.location?.value,
        references = event.references.externalize(),
        recurringGroup = event.recurringGroup?.toString(),
        attendanceSummary = attendance.summary().produce(attendance.attendingRoleBreakdown()),
        attendances = attendance.entries.map { it.produce() },
        substitutes = attendance.substitutes.map { it.produce() },
        myState = attendance.stateOf(viewerId).produce(),
        rosterOverride = event.rosterOverride?.produce(),
        roster = roster.produce(),
    )

private fun com.github.zzave.teambalance.api.domain.model.EventType.produce() =
    EventTypeSummary(id = id.produce(), name = name.value, color = color?.value)
