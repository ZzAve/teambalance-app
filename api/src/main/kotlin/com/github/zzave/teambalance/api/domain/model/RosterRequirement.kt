package com.github.zzave.teambalance.api.domain.model

import com.github.zzave.teambalance.api.domain.exception.UnknownRosterPositionException

@JvmInline
value class PositionSlots(val value: Int) {
    init {
        require(value in 1..MAX) { "A position needs between 1 and $MAX people, was $value" }
    }

    override fun toString(): String = value.toString()

    companion object {
        const val MAX = 99
    }
}

@JvmInline
value class HeadcountTarget(val value: Int) {
    init {
        require(value in 1..MAX) { "A headcount target must be between 1 and $MAX, was $value" }
    }

    override fun toString(): String = value.toString()

    companion object {
        const val MAX = 200
    }
}

data class PositionTarget(
    val positionId: PositionId,
    val slots: PositionSlots,
)

data class RosterRequirement(
    val trackRoster: Boolean,
    val totalTarget: HeadcountTarget? = null,
    val positionTargets: List<PositionTarget> = emptyList(),
) {
    init {
        require(positionTargets.size <= MAX_POSITION_TARGETS) {
            "A roster may target at most $MAX_POSITION_TARGETS positions, had ${positionTargets.size}"
        }
        require(positionTargets.distinctBy { it.positionId }.size == positionTargets.size) {
            "A roster may target each position at most once"
        }
    }

    fun targetFor(positionId: PositionId): PositionSlots? =
        positionTargets.firstOrNull { it.positionId == positionId }?.slots

    fun withoutPosition(positionId: PositionId): RosterRequirement =
        copy(positionTargets = positionTargets.filterNot { it.positionId == positionId })

    fun requireKnownPositions(known: Set<PositionId>) {
        positionTargets.firstOrNull { it.positionId !in known }
            ?.let { throw UnknownRosterPositionException(it.positionId) }
    }

    companion object {
        const val MAX_POSITION_TARGETS = 50

        val OFF = RosterRequirement(trackRoster = false)
    }
}
