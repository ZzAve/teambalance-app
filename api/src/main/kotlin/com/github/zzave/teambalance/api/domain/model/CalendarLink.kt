package com.github.zzave.teambalance.api.domain.model

import java.time.Duration
import java.time.Instant
import java.util.UUID

@JvmInline
value class CalendarLinkId(val value: UUID) {
    override fun toString(): String = value.toString()

    companion object {
        fun random() = CalendarLinkId(UUID.randomUUID())
    }
}

@JvmInline
value class CalendarLinkLabel(val value: String) {
    init {
        require(value.length <= MAX_LENGTH) { "A calendar link label may be at most $MAX_LENGTH characters" }
        require(value.isNotBlank()) { "A calendar link label may not be blank" }
    }

    override fun toString(): String = value

    companion object {
        const val MAX_LENGTH = 50

        fun ofNullable(raw: String?): CalendarLinkLabel? = raw?.trim()?.takeIf { it.isNotBlank() }?.let(::CalendarLinkLabel)
    }
}

/**
 * The subscription URL a calendar client is pointed at — a [CalendarToken] in the only form anything
 * can use it in, which is why the token is never served on its own.
 *
 * [toString] is masked like [CalendarToken]'s, and for the same reason: the token is *in* this string,
 * so a URL in a log line is a live subscription anyone with log access can add to their calendar.
 */
@JvmInline
value class CalendarFeedUrl(val value: String) {
    override fun toString(): String = "CalendarFeedUrl(****)"
}

/**
 * Created explicitly, expires [TTL] later, and is never renewed. An expired row is deliberately
 * kept: it still counts toward [MAX_PER_MEMBER], so a member who cannot create a fourth can see the
 * three that are in the way.
 */
data class CalendarLink(
    val id: CalendarLinkId,
    val userId: UserId,
    val tokenHash: TokenHash,
    val encryptedToken: EncryptedToken,
    val label: CalendarLinkLabel?,
    val createdAt: Instant,
    val expiresAt: Instant,
    val options: CalendarLinkOptions = CalendarLinkOptions(),
) {
    fun isLiveAt(now: Instant): Boolean = expiresAt.isAfter(now)

    companion object {
        val TTL: Duration = Duration.ofDays(365)

        /**
         * Three per member per team, counting expired ones. A cap rather than no cap because every
         * live link is a standing credential; three rather than one because a phone, a laptop and a
         * work calendar is an ordinary thing to want, and expired rows count so the cap cannot be
         * quietly widened by waiting.
         */
        const val MAX_PER_MEMBER = 3
    }
}
