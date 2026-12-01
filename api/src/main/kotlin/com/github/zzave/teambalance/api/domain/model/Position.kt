package com.github.zzave.teambalance.api.domain.model

data class Position(
    val id: PositionId,
    val label: PositionLabel,
    val kind: PositionKind = PositionKind.PLAYING,
)
