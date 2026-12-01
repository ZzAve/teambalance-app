package com.github.zzave.teambalance.api.interfaces

import com.github.zzave.teambalance.api.domain.model.PositionKind as DomainPositionKind
import com.github.zzave.teambalance.api.domain.model.RosterFill
import com.github.zzave.teambalance.api.domain.model.RosterState as DomainRosterState
import com.github.zzave.teambalance.api.interfaces.generated.model.EventRoster
import com.github.zzave.teambalance.api.interfaces.generated.model.PositionKind
import com.github.zzave.teambalance.api.interfaces.generated.model.RosterPosition
import com.github.zzave.teambalance.api.interfaces.generated.model.RosterState

internal fun RosterFill.produce(): EventRoster = EventRoster(
    trackRoster = trackRoster,
    totalTarget = totalTarget?.value?.toLong(),
    totalAttending = totalAttending.value.toLong(),
    playingAttending = playingAttending.value.toLong(),
    staffAttending = staffAttending.value.toLong(),
    substituteAttending = substituteAttending.value.toLong(),
    positions = positions.map {
        RosterPosition(
            id = it.position.id.produce(),
            label = it.position.label.value,
            required = it.required?.value?.toLong(),
            attending = it.attending.value.toLong(),
            kind = it.position.kind.produce(),
        )
    },
    unassignedAttending = unassignedAttending.value.toLong(),
    openSlots = openSlots.value.toLong(),
    state = state.produce(),
)

private fun DomainRosterState.produce(): RosterState = when (this) {
    DomainRosterState.OFF -> RosterState.OFF
    DomainRosterState.TALLY_ONLY -> RosterState.TALLY_ONLY
    DomainRosterState.HEADCOUNT_SHORT -> RosterState.HEADCOUNT_SHORT
    DomainRosterState.HEADCOUNT_FULL -> RosterState.HEADCOUNT_FULL
    DomainRosterState.LINEUP_SET -> RosterState.LINEUP_SET
    DomainRosterState.SPOTS_OPEN -> RosterState.SPOTS_OPEN
    DomainRosterState.CRITICAL -> RosterState.CRITICAL
}

internal fun DomainPositionKind.produce(): PositionKind = when (this) {
    DomainPositionKind.PLAYING -> PositionKind.PLAYING
    DomainPositionKind.STAFF -> PositionKind.STAFF
}

internal fun PositionKind.consume(): DomainPositionKind = when (this) {
    PositionKind.PLAYING -> DomainPositionKind.PLAYING
    PositionKind.STAFF -> DomainPositionKind.STAFF
}
