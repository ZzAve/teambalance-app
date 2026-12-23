package com.github.zzave.teambalance.api.interfaces

import com.github.zzave.teambalance.api.application.AttendanceService
import com.github.zzave.teambalance.api.application.AuthorizationService
import com.github.zzave.teambalance.api.domain.model.AttendanceHistoryEntry
import com.github.zzave.teambalance.api.domain.model.AttendanceId
import com.github.zzave.teambalance.api.domain.model.AttendanceSetter
import com.github.zzave.teambalance.api.domain.model.AttendanceState
import com.github.zzave.teambalance.api.domain.model.MemberAttendance
import com.github.zzave.teambalance.api.domain.model.PositionLabel
import com.github.zzave.teambalance.api.domain.model.UNASSIGNED
import com.github.zzave.teambalance.api.domain.port.CurrentTeamGateway
import com.github.zzave.teambalance.api.domain.port.CurrentUserGateway
import com.github.zzave.teambalance.api.interfaces.generated.endpoint.BulkAttend
import com.github.zzave.teambalance.api.interfaces.generated.endpoint.BulkUndoAttend
import com.github.zzave.teambalance.api.interfaces.generated.endpoint.GetAttendanceHistory
import com.github.zzave.teambalance.api.interfaces.generated.endpoint.ResetAttendance
import com.github.zzave.teambalance.api.interfaces.generated.endpoint.SetAttendance
import com.github.zzave.teambalance.api.interfaces.generated.model.Attendance
import com.github.zzave.teambalance.api.interfaces.generated.model.BulkAttendanceResult
import com.github.zzave.teambalance.api.interfaces.generated.model.AttendanceEntry
import com.github.zzave.teambalance.api.interfaces.generated.model.AttendanceHistory
import com.github.zzave.teambalance.api.interfaces.generated.model.AttendanceChange as GeneratedAttendanceChange
import com.github.zzave.teambalance.api.interfaces.generated.model.AttendanceSetter as GeneratedAttendanceSetter
import com.github.zzave.teambalance.api.interfaces.generated.model.AttendanceSetterKind as GeneratedAttendanceSetterKind
import com.github.zzave.teambalance.api.interfaces.generated.model.DateTimestampWithTimezone
import com.github.zzave.teambalance.api.interfaces.generated.model.AttendanceState as GeneratedAttendanceState
import com.github.zzave.teambalance.api.interfaces.generated.model.AttendanceSummary
import com.github.zzave.teambalance.api.interfaces.generated.model.RoleCount
import org.springframework.web.bind.annotation.RestController

@RestController
class AttendanceController(
    private val attendanceService: AttendanceService,
    private val authorizationService: AuthorizationService,
    private val currentUserGateway: CurrentUserGateway,
    private val currentTeamGateway: CurrentTeamGateway,
) : SetAttendance.Handler,
    BulkAttend.Handler,
    BulkUndoAttend.Handler,
    ResetAttendance.Handler,
    GetAttendanceHistory.Handler {

    override suspend fun getAttendanceHistory(
        request: GetAttendanceHistory.Request,
    ): GetAttendanceHistory.Response<*> =
        attendanceService.attendanceHistory(
            teamId = currentTeamGateway.requireCurrentTeamId(),
            eventId = request.path.eventId.consumeEventId(),
            memberId = request.path.userId.consumeMemberId(),
        )?.let { entries -> GetAttendanceHistory.Response200(AttendanceHistory(entries.map { it.produce() })) }
            ?: GetAttendanceHistory.Response404

    override suspend fun setAttendance(request: SetAttendance.Request): SetAttendance.Response<*> {
        val teamId = currentTeamGateway.requireCurrentTeamId()
        val eventId = request.path.eventId.consumeEventId()
        val memberId = request.path.userId.consumeMemberId()
        val state = request.body.state.consume()

        val attendance = attendanceService.setAttendance(
            teamId = teamId,
            eventId = eventId,
            memberId = memberId,
            state = state,
            changedBy = authorizationService.actorId(currentUserGateway.requireCurrentUserId(), teamId),
        ) ?: return SetAttendance.Response404

        val member = attendanceService.findMember(teamId, memberId)

        return SetAttendance.Response200(
            Attendance(
                id = attendance.id.produce(),
                eventId = attendance.eventId.produce(),
                userId = attendance.memberId.produce(),
                displayName = member?.displayName?.value ?: "Unknown",
                role = (member?.position ?: UNASSIGNED).value,
                state = attendance.state.produce(),
                changedBy = attendance.changedBy.produce(),
                updatedAt = DateTimestampWithTimezone(attendance.updatedAt.toString()),
            )
        )
    }

    // Bulk Attend (ADR-0020). Same shape as the single write above: the tenant and the acting user are
    // server-resolved, while the *target* member and the ids come from the body — trust-based editing
    // means the target may be a teammate, and the service still gates that they are one.
    override suspend fun bulkAttend(request: BulkAttend.Request): BulkAttend.Response<*> {
        val teamId = currentTeamGateway.requireCurrentTeamId()
        val created = attendanceService.bulkAttend(
            teamId = teamId,
            memberId = request.body.userId.consumeMemberId(),
            eventIds = request.body.eventIds.map { it.consumeEventId() },
            state = request.body.state.consume(),
            changedBy = authorizationService.actorId(currentUserGateway.requireCurrentUserId(), teamId),
        )
        return BulkAttend.Response200(BulkAttendanceResult(eventIds = created.map { it.produce() }))
    }

    override suspend fun bulkUndoAttend(request: BulkUndoAttend.Request): BulkUndoAttend.Response<*> {
        val teamId = currentTeamGateway.requireCurrentTeamId()
        val deleted = attendanceService.bulkUndo(
            teamId = teamId,
            memberId = request.body.userId.consumeMemberId(),
            eventIds = request.body.eventIds.map { it.consumeEventId() },
            changedBy = authorizationService.actorId(currentUserGateway.requireCurrentUserId(), teamId),
        )
        return BulkUndoAttend.Response200(BulkAttendanceResult(eventIds = deleted.map { it.produce() }))
    }

    override suspend fun resetAttendance(request: ResetAttendance.Request): ResetAttendance.Response<*> {
        val reset = attendanceService.resetAttendance(
            callerId = currentUserGateway.requireCurrentUserId(),
            teamId = currentTeamGateway.requireCurrentTeamId(),
            eventId = request.path.eventId.consumeEventId(),
        )
        return if (reset) ResetAttendance.Response204 else ResetAttendance.Response404
    }
}

internal fun GeneratedAttendanceState.consume(): AttendanceState = when (this) {
    GeneratedAttendanceState.ATTENDING -> AttendanceState.ATTENDING
    GeneratedAttendanceState.MAYBE -> AttendanceState.MAYBE
    GeneratedAttendanceState.ABSENT -> AttendanceState.ABSENT
    GeneratedAttendanceState.NOT_RESPONDED -> AttendanceState.NOT_RESPONDED
}

internal fun AttendanceId.produce(): String = value.toString()

internal fun AttendanceHistoryEntry.produce() = GeneratedAttendanceChange(
    state = change.state.produce(),
    changedAt = DateTimestampWithTimezone(change.changedAt.toString()),
    setter = setter.produce(),
    confirmation = confirmation,
)

internal fun AttendanceSetter.produce() = when (this) {
    is AttendanceSetter.Member ->
        GeneratedAttendanceSetter(GeneratedAttendanceSetterKind.MEMBER, id.produce(), name.value)
    AttendanceSetter.FormerMember -> GeneratedAttendanceSetter(GeneratedAttendanceSetterKind.FORMER_MEMBER, null, null)
    AttendanceSetter.PlatformAdmin -> GeneratedAttendanceSetter(GeneratedAttendanceSetterKind.PLATFORM_ADMIN, null, null)
}

internal fun MemberAttendance.produce() = AttendanceEntry(
    // A responded member keys off their real row; a not-responded member falls back to their user id.
    id = responseId?.produce() ?: member.memberId.produce(),
    userId = member.memberId.produce(),
    displayName = member.displayName.value,
    role = (member.position ?: UNASSIGNED).value,
    state = state.produce(),
    changedBy = changedBy?.produce(),
    updatedAt = updatedAt?.let { DateTimestampWithTimezone(it.toString()) },
    photoVersion = member.photoVersion?.value,
    hasAccount = member.accountId != null,
)

internal fun Map<AttendanceState, Int>.produce(roleBreakdown: List<Pair<PositionLabel, Int>>) =
    AttendanceSummary(
        attending = (this[AttendanceState.ATTENDING] ?: 0).toLong(),
        maybe = (this[AttendanceState.MAYBE] ?: 0).toLong(),
        absent = (this[AttendanceState.ABSENT] ?: 0).toLong(),
        notResponded = (this[AttendanceState.NOT_RESPONDED] ?: 0).toLong(),
        roleBreakdown = roleBreakdown.map { (role, count) ->
            RoleCount(role = role.value, attending = count.toLong())
        },
    )

internal fun AttendanceState.produce(): GeneratedAttendanceState = when (this) {
    AttendanceState.ATTENDING -> GeneratedAttendanceState.ATTENDING
    AttendanceState.MAYBE -> GeneratedAttendanceState.MAYBE
    AttendanceState.ABSENT -> GeneratedAttendanceState.ABSENT
    AttendanceState.NOT_RESPONDED -> GeneratedAttendanceState.NOT_RESPONDED
}
