package com.github.zzave.teambalance.api.domain.model

import java.util.UUID

@JvmInline
value class AttendanceId(val value: UUID) {
    override fun toString(): String = value.toString()

    companion object {
        fun random(): AttendanceId = AttendanceId(UUID.randomUUID())
    }
}
