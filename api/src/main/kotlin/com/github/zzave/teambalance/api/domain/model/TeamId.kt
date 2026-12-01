package com.github.zzave.teambalance.api.domain.model

import java.util.UUID

@JvmInline
value class TeamId(val value: UUID) {
    override fun toString(): String = value.toString()
}
