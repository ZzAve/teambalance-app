package com.github.zzave.teambalance.api.domain.model

import java.time.DayOfWeek
import java.time.LocalDate
import java.time.temporal.TemporalAdjusters

enum class RecurrenceFrequency { WEEKLY, BIWEEKLY }

data class Recurrence(
    val frequency: RecurrenceFrequency,
    val weekdays: Set<DayOfWeek>,
    val startDate: LocalDate,
    val endDate: LocalDate,
) {
    init {
        require(weekdays.isNotEmpty()) { "A recurring series needs at least one weekday" }
        require(!endDate.isBefore(startDate)) { "Recurrence end date must not be before the start date" }
    }

    fun occurrences(): List<LocalDate> =
        weekdays
            .flatMap { weekday -> occurrencesOn(weekday).take(MAX_OCCURRENCES + 1).toList() }
            .sorted()
            .take(MAX_OCCURRENCES + 1)

    private fun occurrencesOn(weekday: DayOfWeek): Sequence<LocalDate> {
        val stepDays = if (frequency == RecurrenceFrequency.BIWEEKLY) BIWEEKLY_STEP_DAYS else WEEKLY_STEP_DAYS
        return generateSequence(startDate.with(TemporalAdjusters.nextOrSame(weekday))) { it.plusDays(stepDays) }
            .takeWhile { !it.isAfter(endDate) }
    }

    companion object {
        const val MAX_OCCURRENCES = 200

        private const val WEEKLY_STEP_DAYS = 7L
        private const val BIWEEKLY_STEP_DAYS = 14L
    }
}
