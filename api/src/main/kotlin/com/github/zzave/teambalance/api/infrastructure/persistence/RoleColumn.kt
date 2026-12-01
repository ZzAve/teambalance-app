package com.github.zzave.teambalance.api.infrastructure.persistence

import com.github.zzave.teambalance.api.domain.model.Role

internal fun Role.toDbValue(): String = when (this) {
    Role.USER -> "USER"
    Role.ADMIN -> "ADMIN"
}

internal fun String.toRole(): Role = when (this) {
    "USER" -> Role.USER
    "ADMIN" -> Role.ADMIN
    else -> error("Unknown role in the database: '$this'")
}
