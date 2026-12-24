package com.github.zzave.teambalance.api.application

import com.github.zzave.teambalance.api.domain.model.ActAs
import com.github.zzave.teambalance.api.domain.model.Attendance
import com.github.zzave.teambalance.api.domain.model.Event
import com.github.zzave.teambalance.api.domain.model.EventId
import com.github.zzave.teambalance.api.domain.model.EventTitle
import com.github.zzave.teambalance.api.domain.model.EventType
import com.github.zzave.teambalance.api.domain.model.EventTypeId
import com.github.zzave.teambalance.api.domain.model.EventTypeName
import com.github.zzave.teambalance.api.domain.model.MemberId
import com.github.zzave.teambalance.api.domain.model.PositionId
import com.github.zzave.teambalance.api.domain.model.TeamId
import com.github.zzave.teambalance.api.domain.model.UserId
import com.github.zzave.teambalance.api.domain.port.AttendanceRepository
import com.github.zzave.teambalance.api.domain.port.EventRepository
import io.kotest.core.spec.style.FunSpec
import io.kotest.matchers.shouldBe
import java.lang.reflect.Proxy
import java.time.Clock
import java.time.Instant
import java.time.ZoneOffset
import java.util.UUID

class AttendanceServiceTest : FunSpec({
    test("a reset under Act-as is written with the operator's Account id as actor") {
        val now = Instant.parse("2026-09-01T10:00:00Z")
        val teamId = TeamId(UUID.randomUUID())
        val operator = UserId.random()
        val eventId = EventId.random()
        val resets = mutableListOf<Triple<EventId, MemberId, Instant>>()
        val attendances = object : AttendanceRepository by unused() {
            override fun deleteByEventId(eventId: EventId, changedBy: MemberId, at: Instant) {
                resets += Triple(eventId, changedBy, at)
            }
        }
        val events = object : EventRepository by unused() {
            override fun findById(id: EventId): Event = Event(
                id = id,
                eventType = EventType(EventTypeId(UUID.randomUUID()), EventTypeName("Training"), null),
                title = EventTitle("Training"),
                description = null,
                startTime = now,
                endTime = now,
                location = null,
                recurringGroup = null,
                createdBy = MemberId.random(),
                createdAt = now,
            )
        }
        val members = TeamDirectory().teamMemberRepository()
        val service = AttendanceService(
            attendanceRepository = attendances,
            eventRepository = events,
            teamMemberRepository = members,
            authorizationService = AuthorizationService(members, FakeActAsGateway(grant = ActAs.enter(operator, teamId, now))),
            clock = Clock.fixed(now, ZoneOffset.UTC),
        )

        service.resetAttendance(operator, teamId, eventId) shouldBe true

        resets shouldBe listOf(Triple(eventId, MemberId(operator.value), now))
    }
})

// Every call not overridden fails the test.
private inline fun <reified T : Any> unused(): T =
    Proxy.newProxyInstance(T::class.java.classLoader, arrayOf(T::class.java)) { _, method, _ ->
        error("unused: ${method.name}")
    } as T
