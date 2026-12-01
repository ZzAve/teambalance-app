package com.github.zzave.teambalance.api.domain.model

import java.time.Duration
import java.time.Instant

// `const` so they are inlined: an enum entry's initializer runs before its companion object exists.
private const val RELAXED_HOURS = 12L
private const val CLOSING_HOURS = 6L
private const val NEAR_HOURS = 3L
private const val IMMINENT_HOURS = 1L

enum class RefreshCadence(val interval: Duration) {
    RELAXED(Duration.ofHours(RELAXED_HOURS)),

    CLOSING(Duration.ofHours(CLOSING_HOURS)),

    NEAR(Duration.ofHours(NEAR_HOURS)),

    IMMINENT(Duration.ofHours(IMMINENT_HOURS)),
    ;

    companion object {
        private val RELAXED_FROM: Duration = Duration.ofDays(3)

        private val CLOSING_FROM: Duration = Duration.ofHours(36)

        private val NEAR_FROM: Duration = Duration.ofHours(12)

        fun before(nextEventStart: Instant?, now: Instant): RefreshCadence {
            val away = nextEventStart?.let { Duration.between(now, it) } ?: return RELAXED
            return when {
                away >= RELAXED_FROM -> RELAXED
                away >= CLOSING_FROM -> CLOSING
                away >= NEAR_FROM -> NEAR
                else -> IMMINENT
            }
        }
    }
}
