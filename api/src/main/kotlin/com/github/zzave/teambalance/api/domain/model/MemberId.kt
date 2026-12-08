package com.github.zzave.teambalance.api.domain.model

import java.util.UUID

/**
 * The identity of a Member in a Team (`public.team_members.id`). Not a [UserId]: that names the Account
 * (a login), this names the person on a Team's Roster. The two never hold the same value.
 */
@JvmInline
value class MemberId(val value: UUID) {
    override fun toString(): String = value.toString()

    companion object {
        fun random(): MemberId = MemberId(UUID.randomUUID())
    }
}
