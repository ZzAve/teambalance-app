package com.github.zzave.teambalance.api.application

import com.github.zzave.teambalance.api.domain.model.Event
import java.util.UUID

data class RecurringEventSeries(
    val recurringGroup: UUID,
    val events: List<Event>,
)
