package com.github.zzave.teambalance.api.domain.model

import java.time.LocalDate

data class Season(
    val start: LocalDate?,
    val end: LocalDate?,
) {
    val isConfigured: Boolean get() = start != null || end != null

    fun allows(date: LocalDate): Boolean =
        (start == null || !date.isBefore(start)) && (end == null || !date.isAfter(end))

    companion object {
        val UNSET = Season(start = null, end = null)
    }
}
