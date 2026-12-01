package com.github.zzave.teambalance.api.domain.model

import java.time.Duration
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId

object OccurrenceSchedule {

    fun startInstant(date: LocalDate, timeOfDay: LocalTime, zone: ZoneId): Instant =
        date.atTime(timeOfDay).atZone(zone).toInstant()

    fun endInstant(start: Instant, durationMinutes: Long): Instant =
        start.plus(Duration.ofMinutes(durationMinutes))
}
