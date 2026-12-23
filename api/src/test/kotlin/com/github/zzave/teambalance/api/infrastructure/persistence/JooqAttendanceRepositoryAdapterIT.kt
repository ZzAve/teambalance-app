package com.github.zzave.teambalance.api.infrastructure.persistence

import com.github.zzave.teambalance.api.TeamBalanceIT
import com.github.zzave.teambalance.api.domain.exception.EventNotFoundException
import com.github.zzave.teambalance.api.domain.model.Attendance
import com.github.zzave.teambalance.api.domain.model.AttendanceChange
import com.github.zzave.teambalance.api.domain.model.MemberId
import com.github.zzave.teambalance.api.domain.model.AttendanceId
import com.github.zzave.teambalance.api.domain.model.AttendanceState
import com.github.zzave.teambalance.api.domain.model.EventId
import com.github.zzave.teambalance.api.domain.model.SchemaName
import com.github.zzave.teambalance.api.domain.model.TeamId
import com.github.zzave.teambalance.api.domain.model.TenantRouting
import com.github.zzave.teambalance.api.domain.port.AttendanceRepository
import com.github.zzave.teambalance.api.domain.port.TenantScopeGateway
import com.github.zzave.teambalance.api.infrastructure.multitenancy.TenantSchemaAdapter
import com.github.zzave.teambalance.api.interfaces.CalendarLinkFixture
import com.github.zzave.teambalance.api.interfaces.CalendarLinkFixture.ALPHA_MEMBER_ID
import io.kotest.assertions.throwables.shouldThrow
import io.kotest.matchers.collections.shouldContainExactlyInAnyOrder
import io.kotest.matchers.shouldBe
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.jdbc.core.JdbcTemplate
import java.time.Instant
import java.time.temporal.ChronoUnit
import java.util.UUID
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

private val ROUTING = TenantRouting(
    TeamId(UUID.fromString(CalendarLinkFixture.ALPHA_TEAM)),
    SchemaName(CalendarLinkFixture.ALPHA_SCHEMA),
)
private val TRAINING = EventId(UUID.fromString(CalendarLinkFixture.TRAINING_ID))
private val MEMBER = MemberId(UUID.fromString(ALPHA_MEMBER_ID))
private val OTHER_MEMBER = MemberId(UUID.fromString(CalendarLinkFixture.LEAVER_MEMBER_ID))

class JooqAttendanceRepositoryAdapterIT : TeamBalanceIT() {

    @Autowired
    lateinit var attendances: AttendanceRepository

    @Autowired
    lateinit var tenants: TenantScopeGateway

    @Autowired
    lateinit var jdbcTemplate: JdbcTemplate

    @Autowired
    lateinit var tenantSchemaAdapter: TenantSchemaAdapter

    init {
        beforeTest { CalendarLinkFixture.seed(jdbcTemplate, tenantSchemaAdapter) }

        test("saving the same attendance again updates the response in place") {
            val first = attendance(TRAINING, AttendanceState.ATTENDING)
            tenants.within(ROUTING) { attendances.save(first) }

            val changed = first.copy(state = AttendanceState.ABSENT, updatedAt = first.updatedAt.plusSeconds(60))
            tenants.within(ROUTING) { attendances.save(changed) }

            tenants.within(ROUTING) { attendances.findByEventId(TRAINING) } shouldBe listOf(changed)
        }

        test("concurrent first responses for the same event and member leave one row and no failure") {
            val writers = 20
            val ready = CountDownLatch(writers)
            val go = CountDownLatch(1)
            val pool = Executors.newFixedThreadPool(writers)
            val results = (1..writers).map {
                pool.submit<Attendance> {
                    ready.countDown()
                    go.await()
                    tenants.within(ROUTING) { attendances.save(attendance(TRAINING, AttendanceState.ATTENDING)) }
                }
            }
            ready.await()
            go.countDown()
            val saved = results.map { it.get(30, TimeUnit.SECONDS) }
            pool.shutdown()

            val stored = tenants.within(ROUTING) { attendances.findByEventId(TRAINING) }
            stored.size shouldBe 1
            saved.forEach { it.id shouldBe stored.single().id }
            changeCount() shouldBe 1
        }

        test("saving for an unknown event fails and writes nothing") {
            val unknown = EventId.random()

            shouldThrow<EventNotFoundException> {
                tenants.within(ROUTING) { attendances.save(attendance(unknown, AttendanceState.MAYBE)) }
            }
        }

        test("a bulk save naming an unknown event rolls back the rows before it") {
            val valid = attendance(TRAINING, AttendanceState.ATTENDING)

            shouldThrow<EventNotFoundException> {
                tenants.within(ROUTING) {
                    attendances.saveAll(listOf(valid, attendance(EventId.random(), AttendanceState.ATTENDING)))
                }
            }

            tenants.within(ROUTING) { attendances.findByEventId(TRAINING) } shouldBe emptyList()
            changeCount() shouldBe 0
        }

        test("a first answer and a changed answer each write one change") {
            val first = attendance(TRAINING, AttendanceState.ATTENDING)
            val second = first.copy(state = AttendanceState.ABSENT, updatedAt = first.updatedAt.plusSeconds(60))

            tenants.within(ROUTING) {
                attendances.save(first)
                attendances.save(second)
            }

            tenants.within(ROUTING) { attendances.findChanges(TRAINING, MEMBER) } shouldBe listOf(
                AttendanceChange(AttendanceState.ATTENDING, MEMBER, first.updatedAt),
                AttendanceChange(AttendanceState.ABSENT, MEMBER, second.updatedAt),
            )
        }

        test("a write that changes neither state nor setter writes nothing") {
            val first = attendance(TRAINING, AttendanceState.ATTENDING)
            tenants.within(ROUTING) { attendances.save(first) }

            val saved = tenants.within(ROUTING) {
                attendances.save(first.copy(updatedAt = first.updatedAt.plusSeconds(60)))
            }

            saved shouldBe first
            tenants.within(ROUTING) { attendances.findByEventId(TRAINING) } shouldBe listOf(first)
            changeCount() shouldBe 1
        }

        // changed_at is the app clock from before the row lock, so it can disagree with the order of the writes.
        test("the history is in the order the changes were written, not by their time") {
            val first = attendance(TRAINING, AttendanceState.ATTENDING)
            val second = first.copy(state = AttendanceState.ABSENT, updatedAt = first.updatedAt.minusSeconds(60))

            tenants.within(ROUTING) {
                attendances.save(first)
                attendances.save(second)
            }

            tenants.within(ROUTING) { attendances.findChanges(TRAINING, MEMBER) }.map { it.state } shouldBe
                listOf(AttendanceState.ATTENDING, AttendanceState.ABSENT)
        }

        test("a reset that deletes a stored NOT_RESPONDED row writes no change") {
            CalendarLinkFixture.answer(jdbcTemplate, ALPHA_MEMBER_ID, "NOT_RESPONDED")

            tenants.within(ROUTING) { attendances.deleteByEventId(TRAINING, MEMBER, Instant.now()) }

            tenants.within(ROUTING) { attendances.findByEventId(TRAINING) } shouldBe emptyList()
            changeCount() shouldBe 0
        }

        test("a bulk undo that deletes a stored NOT_RESPONDED row writes no change") {
            CalendarLinkFixture.answer(jdbcTemplate, ALPHA_MEMBER_ID, "NOT_RESPONDED")

            val deleted = tenants.within(ROUTING) {
                attendances.deleteByMemberIdAndEventIds(MEMBER, listOf(TRAINING), MEMBER, Instant.now())
            }

            deleted shouldBe listOf(TRAINING)
            changeCount() shouldBe 0
        }

        test("deleting an event deletes its history") {
            tenants.within(ROUTING) { attendances.save(attendance(TRAINING, AttendanceState.ATTENDING)) }
            changeCount() shouldBe 1

            jdbcTemplate.update("DELETE FROM ${CalendarLinkFixture.ALPHA_SCHEMA}.events WHERE uuid = ?::uuid", TRAINING.value)

            changeCount() shouldBe 0
        }

        test("deleting returns only the events whose rows existed") {
            val otherEvent = EventId.random()
            CalendarLinkFixture.extraEvent(
                jdbcTemplate, Instant.parse("2099-02-01T18:00:00Z"), id = otherEvent.value.toString(),
            )
            tenants.within(ROUTING) { attendances.save(attendance(TRAINING, AttendanceState.ATTENDING)) }

            val deleted = tenants.within(ROUTING) {
                attendances.deleteByMemberIdAndEventIds(MEMBER, listOf(TRAINING, otherEvent, EventId.random()), MEMBER, Instant.now())
            }

            deleted shouldContainExactlyInAnyOrder listOf(TRAINING)
            tenants.within(ROUTING) { attendances.findByEventId(TRAINING) } shouldBe emptyList()
        }

        test("bulk undo deletes the caller's rows and leaves another member's rows for the same events") {
            val second = addEvent()
            val events = listOf(TRAINING, second)
            tenants.within(ROUTING) {
                events.forEach { attendances.save(attendance(it, AttendanceState.ATTENDING)) }
                events.forEach { attendances.save(attendance(it, AttendanceState.MAYBE, OTHER_MEMBER)) }
            }

            val deleted = tenants.within(ROUTING) { attendances.deleteByMemberIdAndEventIds(MEMBER, events, MEMBER, Instant.now()) }

            deleted shouldContainExactlyInAnyOrder events
            tenants.within(ROUTING) { attendances.findByMemberIdAndEventIds(MEMBER, events) } shouldBe emptyList()
            tenants.within(ROUTING) { attendances.findByMemberIdAndEventIds(OTHER_MEMBER, events) }
                .map { it.eventId } shouldContainExactlyInAnyOrder events
        }

        test("bulk undo leaves an answer someone else gave after the bulk attend") {
            val second = addEvent()
            val events = listOf(TRAINING, second)
            tenants.within(ROUTING) {
                attendances.saveAll(events.map { attendance(it, AttendanceState.ATTENDING, changedBy = OTHER_MEMBER) })
            }
            val answeredLater = attendance(second, AttendanceState.ABSENT)
            tenants.within(ROUTING) { attendances.save(answeredLater) }

            val deleted = tenants.within(ROUTING) { attendances.deleteByMemberIdAndEventIds(MEMBER, events, OTHER_MEMBER, Instant.now()) }

            deleted shouldBe listOf(TRAINING)
            tenants.within(ROUTING) { attendances.findByMemberIdAndEventIds(MEMBER, events) }
                .map { it.eventId to it.state } shouldBe listOf(second to AttendanceState.ABSENT)
        }

        test("repeating a bulk undo for the same member returns nothing") {
            val second = addEvent()
            val events = listOf(TRAINING, second)
            tenants.within(ROUTING) {
                events.forEach { attendances.save(attendance(it, AttendanceState.ATTENDING)) }
                attendances.deleteByMemberIdAndEventIds(MEMBER, events, MEMBER, Instant.now())
            }

            val repeated = tenants.within(ROUTING) { attendances.deleteByMemberIdAndEventIds(MEMBER, events, MEMBER, Instant.now()) }

            repeated shouldBe emptyList()
        }
    }

    // The fixture deletes every Alpha event before each test, which empties the history too.
    private fun changeCount(): Int = jdbcTemplate.queryForObject(
        "SELECT count(*) FROM ${CalendarLinkFixture.ALPHA_SCHEMA}.attendance_changes",
        Int::class.java,
    )!!

    private fun addEvent(): EventId {
        val id = EventId.random()
        CalendarLinkFixture.extraEvent(
            jdbcTemplate, Instant.parse("2099-02-01T18:00:00Z"), id = id.value.toString(),
        )
        return id
    }

    private fun attendance(
        eventId: EventId,
        state: AttendanceState,
        memberId: MemberId = MEMBER,
        changedBy: MemberId = memberId,
    ) = Attendance(
        id = AttendanceId.random(),
        eventId = eventId,
        memberId = memberId,
        state = state,
        updatedAt = Instant.now().truncatedTo(ChronoUnit.MICROS),
        changedBy = changedBy,
    )
}
