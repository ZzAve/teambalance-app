package com.github.zzave.teambalance.api.domain.model

import java.time.Duration
import java.time.Instant
import java.util.UUID

@JvmInline
value class ActAsId(val value: UUID) {
    override fun toString(): String = value.toString()

    companion object {
        fun random() = ActAsId(UUID.randomUUID())
    }
}

/** How a team-visible record renders its actor: generically, never by name (ADR-0024 §4). */
enum class ActorKind {
    MEMBER,
    PLATFORM_ADMIN,
}

data class ActAs(
    val id: ActAsId,
    val teamId: TeamId,
    /** The real user behind the grant — kept for forensics, never rendered to the team. */
    val userId: UserId,
    val actorKind: ActorKind,
    val enteredAt: Instant,
    val lastActiveAt: Instant,
    val expiresAt: Instant,
    val exitedAt: Instant?,
) {
    fun isActiveAt(now: Instant): Boolean = exitedAt == null && expiresAt.isAfter(now)

    fun slidTo(now: Instant): ActAs = copy(lastActiveAt = now, expiresAt = now.plus(ACT_AS_TTL))

    companion object {
        /**
         * Sixty minutes, sliding on activity (ADR-0024 §4). Sessions themselves last four weeks
         * (ADR-0015) precisely so nobody thinks about them; act-as riding that unchanged would mean
         * "I popped into Dames 5 on Tuesday" is still true on Friday.
         */
        val ACT_AS_TTL: Duration = Duration.ofMinutes(60)

        fun enter(userId: UserId, teamId: TeamId, now: Instant) = ActAs(
            id = ActAsId.random(),
            teamId = teamId,
            userId = userId,
            actorKind = ActorKind.PLATFORM_ADMIN,
            enteredAt = now,
            lastActiveAt = now,
            expiresAt = now.plus(ACT_AS_TTL),
            exitedAt = null,
        )
    }
}
