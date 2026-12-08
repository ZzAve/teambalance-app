package com.github.zzave.teambalance.api.domain.model

import io.kotest.assertions.throwables.shouldThrow
import io.kotest.core.spec.style.FunSpec
import io.kotest.matchers.collections.shouldBeEmpty
import io.kotest.matchers.collections.shouldContainExactly
import io.kotest.matchers.collections.shouldNotContain
import io.kotest.matchers.shouldBe
import java.time.Duration
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import java.util.UUID

class SeriesModificationTest : FunSpec({

    val zone = ZoneId.of("Europe/Amsterdam")
    val training = EventType(id = EventTypeId(UUID.randomUUID()), name = EventTypeName("Training"), color = HexColor("#123456"))
    val match = EventType(id = EventTypeId(UUID.randomUUID()), name = EventTypeName("Match"), color = HexColor("#abcdef"))
    val originalGroup = UUID.randomUUID()
    val tailGroup = UUID.fromString("00000000-0000-0000-0000-0000000000aa")

    fun occurrence(date: String, group: UUID? = originalGroup): Event {
        val start = LocalDate.parse(date).atTime(LocalTime.of(20, 30)).atZone(zone).toInstant()
        return Event(
            id = EventId(UUID.nameUUIDFromBytes(date.toByteArray())),
            eventType = training,
            title = EventTitle("Weekly Training"),
            description = EventDescription("old"),
            startTime = start,
            endTime = start.plus(Duration.ofMinutes(90)),
            location = EventLocation("Gym"),
            references = emptyList(),
            recurringGroup = group,
            createdBy = MemberId.random(),
            createdAt = Instant.parse("2026-01-01T00:00:00Z"),
        )
    }

    val d1 = occurrence("2026-09-01")
    val d2 = occurrence("2026-09-08")
    val d3 = occurrence("2026-09-15")
    val d4 = occurrence("2026-09-22")
    // Deliberately unsorted, to prove the planner orders by start time itself.
    val series = listOf(d3, d1, d4, d2)

    // An edit that changes the type/title/description/location and moves the time-of-day 20:30 → 19:00,
    // keeping the 90-minute duration. Its date (on d2, 2026-09-08) is only honoured for THIS.
    fun editOn(date: String = "2026-09-08", time: LocalTime = LocalTime.of(19, 0)): EventEdit {
        val start = LocalDate.parse(date).atTime(time).atZone(zone).toInstant()
        return EventEdit(
            eventType = match,
            title = EventTitle("Friendly Match"),
            description = EventDescription("new"),
            location = EventLocation("Sportcampus"),
            references = emptyList(),
            startTime = start,
            endTime = start.plus(Duration.ofMinutes(90)),
        )
    }

    val setter = PositionId(UUID.randomUUID())
    val twoSetters = RosterRequirement(
        trackRoster = true,
        positionTargets = listOf(PositionTarget(setter, PositionSlots(2))),
    )
    val headcountOnly = RosterRequirement(trackRoster = true, totalTarget = HeadcountTarget(8))

    fun EventEdit.withRoster(requirement: RosterRequirement?): EventEdit = copy(rosterOverride = requirement)

    fun timeOfDay(instant: Instant): LocalTime = instant.atZone(zone).toLocalTime()
    fun localDate(instant: Instant): LocalDate = instant.atZone(zone).toLocalDate()

    test("edit THIS on a middle occurrence detaches it, regroups the tail, leaves the head untouched") {
        val plan = SeriesModification.planEdit(series, d2.id, EventSeriesScope.THIS, editOn(), tailGroup, zone)

        plan.edited.map { it.id } shouldContainExactly listOf(d2.id)
        val editedD2 = plan.edited.single()
        editedD2.recurringGroup shouldBe null
        editedD2.title shouldBe EventTitle("Friendly Match")
        editedD2.eventType shouldBe match
        localDate(editedD2.startTime) shouldBe LocalDate.parse("2026-09-08")
        timeOfDay(editedD2.startTime) shouldBe LocalTime.of(19, 0)

        plan.regrouped.map { it.id } shouldContainExactly listOf(d3.id, d4.id)
        plan.regrouped.forEach {
            it.recurringGroup shouldBe tailGroup
            it.title shouldBe EventTitle("Weekly Training")
        }
        plan.toPersist.map { it.id } shouldContainExactly listOf(d2.id, d3.id, d4.id)

        // The write path stamps a revision time on what it edited, and leaves the detached tail alone:
        // nothing a calendar subscriber can see about those occurrences changed, so bumping them would
        // churn every subscription for a split that is invisible to it (ADR-0039).
        val revised = java.time.Instant.parse("2026-11-02T10:00:00Z")
        plan.revisedAt(revised).associate { it.id to it.updatedAt } shouldBe mapOf(
            d2.id to revised,
            d3.id to d3.updatedAt,
            d4.id to d4.updatedAt,
        )
    }

    test("edit THIS on the first occurrence regroups the whole tail and detaches only the first") {
        val plan = SeriesModification.planEdit(series, d1.id, EventSeriesScope.THIS, editOn(date = "2026-09-01"), tailGroup, zone)

        plan.edited.map { it.id } shouldContainExactly listOf(d1.id)
        plan.edited.single().recurringGroup shouldBe null
        plan.regrouped.map { it.id } shouldContainExactly listOf(d2.id, d3.id, d4.id)
        plan.regrouped.forEach { it.recurringGroup shouldBe tailGroup }
    }

    test("edit THIS on the last occurrence detaches it and leaves no tail to regroup") {
        val plan = SeriesModification.planEdit(series, d4.id, EventSeriesScope.THIS, editOn(date = "2026-09-22"), tailGroup, zone)

        plan.edited.map { it.id } shouldContainExactly listOf(d4.id)
        plan.edited.single().recurringGroup shouldBe null
        plan.regrouped.shouldBeEmpty()
    }

    test("edit THIS_AND_FOLLOWING moves target+following to a new group, keeps the head, propagates time not date") {
        val plan = SeriesModification.planEdit(series, d2.id, EventSeriesScope.THIS_AND_FOLLOWING, editOn(), tailGroup, zone)

        plan.edited.map { it.id } shouldContainExactly listOf(d2.id, d3.id, d4.id)
        plan.regrouped.shouldBeEmpty()
        plan.edited.forEach {
            it.recurringGroup shouldBe tailGroup
            it.title shouldBe EventTitle("Friendly Match")
            timeOfDay(it.startTime) shouldBe LocalTime.of(19, 0)
        }
        localDate(plan.edited[0].startTime) shouldBe LocalDate.parse("2026-09-08")
        localDate(plan.edited[1].startTime) shouldBe LocalDate.parse("2026-09-15")
        localDate(plan.edited[2].startTime) shouldBe LocalDate.parse("2026-09-22")
        plan.edited.forEach { Duration.between(it.startTime, it.endTime) shouldBe Duration.ofMinutes(90) }
        plan.toPersist.map { it.id } shouldNotContain d1.id
    }

    test("edit ALL applies to every occurrence, keeps the original group, keeps each own date") {
        val plan = SeriesModification.planEdit(series, d2.id, EventSeriesScope.ALL, editOn(), tailGroup, zone)

        plan.edited.map { it.id } shouldContainExactly listOf(d1.id, d2.id, d3.id, d4.id)
        plan.regrouped.shouldBeEmpty()
        plan.edited.forEach {
            it.recurringGroup shouldBe originalGroup
            it.title shouldBe EventTitle("Friendly Match")
            timeOfDay(it.startTime) shouldBe LocalTime.of(19, 0)
        }
        localDate(plan.edited[0].startTime) shouldBe LocalDate.parse("2026-09-01")
        localDate(plan.edited[3].startTime) shouldBe LocalDate.parse("2026-09-22")
    }

    test("edit ALL that does not change the time-of-day leaves every start exactly where it was") {
        // Same 20:30 as the originals — grandfathering hinges on the start being genuinely unchanged.
        val plan = SeriesModification.planEdit(
            series, d2.id, EventSeriesScope.ALL, editOn(time = LocalTime.of(20, 30)), tailGroup, zone,
        )
        plan.edited.forEach { edited ->
            val original = series.single { it.id == edited.id }
            edited.startTime shouldBe original.startTime
        }
    }

    test("delete THIS removes only the target and never touches the survivors' group") {
        SeriesModification.planDelete(series, d2.id, EventSeriesScope.THIS) shouldContainExactly listOf(d2.id)
    }

    test("delete THIS_AND_FOLLOWING removes the target and every later occurrence") {
        SeriesModification.planDelete(series, d2.id, EventSeriesScope.THIS_AND_FOLLOWING) shouldContainExactly
            listOf(d2.id, d3.id, d4.id)
    }

    test("delete ALL removes every occurrence in the group") {
        SeriesModification.planDelete(series, d3.id, EventSeriesScope.ALL) shouldContainExactly
            listOf(d1.id, d2.id, d3.id, d4.id)
    }

    test("a standalone event edits only itself regardless of scope, staying group-less") {
        val standalone = occurrence("2026-12-01", group = null)
        val edit = editOn(date = "2026-12-01")
        EventSeriesScope.entries.forEach { scope ->
            val plan = SeriesModification.planEdit(listOf(standalone), standalone.id, scope, edit, tailGroup, zone)
            plan.edited.map { it.id } shouldContainExactly listOf(standalone.id)
            plan.regrouped.shouldBeEmpty()
            plan.edited.single().recurringGroup shouldBe null
        }
    }

    // The roster requirement propagates exactly like every other edited field: a scoped edit means
    // "these occurrences now need this lineup". Setting it on one Tuesday and not the rest would be
    // an edit that silently did less than the scope it was given.
    test("edit THIS applies the roster requirement to the target alone") {
        val plan = SeriesModification.planEdit(series, d2.id, EventSeriesScope.THIS, editOn().withRoster(twoSetters), tailGroup, zone)

        plan.edited.single().rosterOverride shouldBe twoSetters
        plan.regrouped.forEach { it.rosterOverride shouldBe null }
    }

    test("edit THIS_AND_FOLLOWING applies the roster requirement to the target and every later occurrence") {
        val edit = editOn().withRoster(twoSetters)
        val plan = SeriesModification.planEdit(series, d2.id, EventSeriesScope.THIS_AND_FOLLOWING, edit, tailGroup, zone)

        plan.edited.map { it.id } shouldContainExactly listOf(d2.id, d3.id, d4.id)
        plan.edited.forEach { it.rosterOverride shouldBe twoSetters }
    }

    test("edit ALL applies the roster requirement to every occurrence in the series") {
        val plan = SeriesModification.planEdit(series, d2.id, EventSeriesScope.ALL, editOn().withRoster(twoSetters), tailGroup, zone)

        plan.edited.map { it.id } shouldContainExactly listOf(d1.id, d2.id, d3.id, d4.id)
        plan.edited.forEach { it.rosterOverride shouldBe twoSetters }
    }

    test("a bulk edit carrying no override drops the whole scope back to inheriting the type default") {
        // The override is a whole replacement, so "no override" is a value the edit carries, not an
        // omission: a series previously pinned to its own lineup returns to following its type.
        val pinned = series.map { it.copy(rosterOverride = twoSetters) }

        val plan = SeriesModification.planEdit(pinned, d2.id, EventSeriesScope.ALL, editOn(), tailGroup, zone)

        plan.edited.forEach { it.rosterOverride shouldBe null }
    }

    test("a bulk edit overwrites an occurrence that carried a different requirement of its own") {
        val mixed = listOf(d1, d2.copy(rosterOverride = headcountOnly), d3, d4)

        val edit = editOn(date = "2026-09-01").withRoster(twoSetters)
        val plan = SeriesModification.planEdit(mixed, d1.id, EventSeriesScope.ALL, edit, tailGroup, zone)

        plan.edited.forEach { it.rosterOverride shouldBe twoSetters }
    }

    test("an unknown target id is rejected") {
        shouldThrow<IllegalArgumentException> {
            SeriesModification.planEdit(series, EventId(UUID.randomUUID()), EventSeriesScope.THIS, editOn(), tailGroup, zone)
        }
        shouldThrow<IllegalArgumentException> {
            SeriesModification.planDelete(series, EventId(UUID.randomUUID()), EventSeriesScope.ALL)
        }
    }
})
