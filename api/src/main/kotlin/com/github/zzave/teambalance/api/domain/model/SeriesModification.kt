package com.github.zzave.teambalance.api.domain.model

import java.time.Duration
import java.time.Instant
import java.time.ZoneId
import java.util.UUID

data class EventEdit(
    val eventType: EventType,
    val title: EventTitle,
    val description: EventDescription?,
    val location: EventLocation?,
    val references: List<EventReference>,
    val startTime: Instant,
    val endTime: Instant,
    val rosterOverride: RosterRequirement? = null,
)

data class SeriesEditPlan(
    val edited: List<Event>,
    val regrouped: List<Event>,
) {
    val toPersist: List<Event> get() = edited + regrouped

    fun revisedAt(now: Instant): List<Event> = edited.map { it.copy(updatedAt = now) } + regrouped
}

object SeriesModification {

    fun planEdit(
        series: List<Event>,
        targetId: EventId,
        scope: EventSeriesScope,
        edit: EventEdit,
        newTailGroup: UUID,
        zone: ZoneId,
    ): SeriesEditPlan {
        val ordered = series.sortedBy { it.startTime }
        val idx = ordered.indexOfFirst { it.id == targetId }
        require(idx >= 0) { "target $targetId is not part of the series" }
        val target = ordered[idx]

        return plan(ordered, idx, target, scope, edit, newTailGroup, zone)
    }

    @Suppress("LongParameterList")
    private fun plan(
        ordered: List<Event>,
        idx: Int,
        target: Event,
        scope: EventSeriesScope,
        edit: EventEdit,
        newTailGroup: UUID,
        zone: ZoneId,
    ): SeriesEditPlan {
        return when (scope) {
            EventSeriesScope.THIS -> SeriesEditPlan(
                edited = listOf(target.applyMoved(edit, group = null)),
                regrouped = ordered.drop(idx + 1).map { it.copy(recurringGroup = newTailGroup) },
            )

            EventSeriesScope.THIS_AND_FOLLOWING -> {
                val tailGroup = if (idx > 0) newTailGroup else target.recurringGroup
                SeriesEditPlan(
                    edited = ordered.drop(idx).map { it.applyBulk(edit, group = tailGroup, zone = zone) },
                    regrouped = emptyList(),
                )
            }

            EventSeriesScope.ALL -> SeriesEditPlan(
                edited = ordered.map { it.applyBulk(edit, group = it.recurringGroup, zone = zone) },
                regrouped = emptyList(),
            )
        }
    }

    fun planDelete(
        series: List<Event>,
        targetId: EventId,
        scope: EventSeriesScope,
    ): List<EventId> {
        val ordered = series.sortedBy { it.startTime }
        val idx = ordered.indexOfFirst { it.id == targetId }
        require(idx >= 0) { "target $targetId is not part of the series" }

        return when (scope) {
            EventSeriesScope.THIS -> listOf(targetId)
            EventSeriesScope.THIS_AND_FOLLOWING -> ordered.drop(idx).map { it.id }
            EventSeriesScope.ALL -> ordered.map { it.id }
        }
    }

    private fun Event.applyMoved(edit: EventEdit, group: UUID?): Event =
        copy(
            eventType = edit.eventType,
            title = edit.title,
            description = edit.description,
            location = edit.location,
            references = edit.references,
            startTime = edit.startTime,
            endTime = edit.endTime,
            recurringGroup = group,
            rosterOverride = edit.rosterOverride,
        )

    private fun Event.applyBulk(edit: EventEdit, group: UUID?, zone: ZoneId): Event {
        val timeOfDay = edit.startTime.atZone(zone).toLocalTime()
        val duration = Duration.between(edit.startTime, edit.endTime)
        val newStart = OccurrenceSchedule.startInstant(startTime.atZone(zone).toLocalDate(), timeOfDay, zone)
        return copy(
            eventType = edit.eventType,
            title = edit.title,
            description = edit.description,
            location = edit.location,
            references = edit.references,
            startTime = newStart,
            endTime = newStart.plus(duration),
            recurringGroup = group,
            rosterOverride = edit.rosterOverride,
        )
    }
}
