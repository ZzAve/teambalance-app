package com.github.zzave.teambalance.api.domain.model

import com.github.zzave.teambalance.api.domain.exception.EventOutsideSeasonException
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId

class SeasonPolicy(
    private val season: Season,
    private val zone: ZoneId,
) {
    fun requireCreatable(start: Instant) = requireWithinSeason(start.toSeasonDate())

    fun requireAllCreatable(dates: List<LocalDate>) = dates.forEach { requireWithinSeason(it) }

    fun requireEditable(plan: SeriesEditPlan, originalStarts: Map<EventId, Instant>) =
        plan.toPersist
            .filter { it.startTime != originalStarts[it.id] }
            .forEach { requireWithinSeason(it.startTime.toSeasonDate()) }

    private fun requireWithinSeason(date: LocalDate) {
        if (!season.allows(date)) throw EventOutsideSeasonException(date)
    }

    private fun Instant.toSeasonDate(): LocalDate = atZone(zone).toLocalDate()
}
