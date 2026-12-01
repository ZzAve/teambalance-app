package com.github.zzave.teambalance.api.interfaces

import com.github.zzave.teambalance.api.domain.model.HeadcountTarget
import com.github.zzave.teambalance.api.domain.model.PositionSlots
import com.github.zzave.teambalance.api.domain.model.PositionTarget as DomainPositionTarget
import com.github.zzave.teambalance.api.domain.model.RosterRequirement as DomainRosterRequirement
import com.github.zzave.teambalance.api.interfaces.generated.model.PositionTarget
import com.github.zzave.teambalance.api.interfaces.generated.model.RosterRequirement

internal fun RosterRequirement.consume(): DomainRosterRequirement = DomainRosterRequirement(
    trackRoster = trackRoster,
    totalTarget = totalTarget?.takeIf { it != 0L }?.let { HeadcountTarget(it.toCount()) },
    positionTargets = positionTargets
        .filterNot { it.count == 0L }
        .map {
            DomainPositionTarget(
                positionId = it.positionId.consumePositionId(),
                slots = PositionSlots(it.count.toCount()),
            )
        },
)

private fun Long.toCount(): Int = if (this in Int.MIN_VALUE.toLong()..Int.MAX_VALUE.toLong()) toInt() else Int.MAX_VALUE

internal fun DomainRosterRequirement.produce(): RosterRequirement = RosterRequirement(
    trackRoster = trackRoster,
    totalTarget = totalTarget?.value?.toLong(),
    positionTargets = positionTargets.map {
        PositionTarget(positionId = it.positionId.produce(), count = it.slots.value.toLong())
    },
)
