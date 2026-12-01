package com.github.zzave.teambalance.api.interfaces

import com.github.zzave.teambalance.api.application.CalendarLinkService
import com.github.zzave.teambalance.api.application.IssuedCalendarLink
import com.github.zzave.teambalance.api.domain.model.CalendarLinkId
import com.github.zzave.teambalance.api.domain.model.CalendarLinkOptions
import com.github.zzave.teambalance.api.domain.model.CalendarNameSuffix
import com.github.zzave.teambalance.api.domain.model.EventTypeId
import com.github.zzave.teambalance.api.domain.port.CurrentTeamGateway
import com.github.zzave.teambalance.api.domain.port.CurrentUserGateway
import com.github.zzave.teambalance.api.interfaces.generated.endpoint.CreateCalendarLink
import com.github.zzave.teambalance.api.interfaces.generated.endpoint.DeleteCalendarLink
import com.github.zzave.teambalance.api.interfaces.generated.endpoint.ListCalendarLinks
import com.github.zzave.teambalance.api.interfaces.generated.endpoint.UpdateCalendarLink
import com.github.zzave.teambalance.api.interfaces.generated.model.CalendarLinkList
import com.github.zzave.teambalance.api.interfaces.generated.model.CalendarLinkRequest
import org.springframework.web.bind.annotation.RestController
import java.util.UUID
import com.github.zzave.teambalance.api.interfaces.generated.model.CalendarLink as CalendarLinkDto

@RestController
class CalendarLinkController(
    private val calendarLinkService: CalendarLinkService,
    private val currentUserGateway: CurrentUserGateway,
    private val currentTeamGateway: CurrentTeamGateway,
) : ListCalendarLinks.Handler,
    CreateCalendarLink.Handler,
    UpdateCalendarLink.Handler,
    DeleteCalendarLink.Handler {

    override suspend fun listCalendarLinks(request: ListCalendarLinks.Request): ListCalendarLinks.Response<*> {
        val links = calendarLinkService.listLinks(
            callerId = currentUserGateway.requireCurrentUserId(),
            teamId = currentTeamGateway.requireCurrentTeamId(),
        )
        return ListCalendarLinks.Response200(CalendarLinkList(links.map { it.toDto() }))
    }

    override suspend fun createCalendarLink(request: CreateCalendarLink.Request): CreateCalendarLink.Response<*> {
        val created = calendarLinkService.createLink(
            callerId = currentUserGateway.requireCurrentUserId(),
            teamId = currentTeamGateway.requireCurrentTeamId(),
            rawLabel = request.body.label,
            options = request.body.toOptions(),
        )
        return CreateCalendarLink.Response201(created.toDto())
    }

    override suspend fun updateCalendarLink(request: UpdateCalendarLink.Request): UpdateCalendarLink.Response<*> {
        val updated = calendarLinkService.updateLink(
            callerId = currentUserGateway.requireCurrentUserId(),
            teamId = currentTeamGateway.requireCurrentTeamId(),
            id = CalendarLinkId(UUID.fromString(request.path.id)),
            rawLabel = request.body.label,
            options = request.body.toOptions(),
        )
        return UpdateCalendarLink.Response200(updated.toDto())
    }

    override suspend fun deleteCalendarLink(request: DeleteCalendarLink.Request): DeleteCalendarLink.Response<*> {
        calendarLinkService.deleteLink(
            callerId = currentUserGateway.requireCurrentUserId(),
            teamId = currentTeamGateway.requireCurrentTeamId(),
            id = CalendarLinkId(UUID.fromString(request.path.id)),
        )
        return DeleteCalendarLink.Response204
    }
}

private fun IssuedCalendarLink.toDto() = CalendarLinkDto(
    id = id.value.toString(),
    label = label?.value,
    createdAt = createdAt.toString(),
    expiresAt = expiresAt.toString(),
    expired = expired,
    url = url?.value,
    attendanceStates = options.attendanceStates.sorted().map { it.produce() },
    showAttendancePrefix = options.showAttendancePrefix,
    calendarNameSuffix = options.calendarNameSuffix?.value,
    eventTypeIds = options.eventTypeIds?.map { it.value.toString() }?.sorted(),
)

private fun CalendarLinkRequest.toOptions(): CalendarLinkOptions {
    val defaults = CalendarLinkOptions()
    return CalendarLinkOptions(
        attendanceStates = attendanceStates?.map { it.consume() }?.toSet() ?: defaults.attendanceStates,
        eventTypeIds = eventTypeIds?.map { EventTypeId(UUID.fromString(it)) }?.toSet(),
        showAttendancePrefix = showAttendancePrefix ?: defaults.showAttendancePrefix,
        calendarNameSuffix = CalendarNameSuffix.ofNullable(calendarNameSuffix),
    )
}
