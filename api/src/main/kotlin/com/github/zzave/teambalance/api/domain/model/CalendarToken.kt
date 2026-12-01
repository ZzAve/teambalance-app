package com.github.zzave.teambalance.api.domain.model

/**
 * [toString] is masked for the same reason [InviteToken]'s is — a token that lands in a log line is a
 * token anyone with log access can subscribe to.
 */
@JvmInline
value class CalendarToken(val value: String) {
    override fun toString(): String = "CalendarToken(****)"
}
