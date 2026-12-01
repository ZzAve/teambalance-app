package com.github.zzave.teambalance.api.domain.model

import java.util.UUID

@JvmInline
value class PositionId(val value: UUID) {
    override fun toString(): String = value.toString()
}
