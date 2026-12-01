package com.github.zzave.teambalance.api.domain.model

import java.time.Duration
import java.time.Instant

// `const` so they are inlined: an enum entry's initializer runs before its companion object exists.
private const val RELAXED_HOURS = 12L
private const val CLOSING_HOURS = 6L
private const val NEAR_HOURS = 3L
private const val IMMINENT_HOURS = 1L

/**
 * How often a subscribed calendar is asked to come back for a **Calendar link** feed (ADR-0039), and
 * the rule that decides it: the closer the next Event, the tighter the cadence.
 *
 * A flat interval has to be wrong in one direction or the other. Hourly polling of a team whose next
 * training is a fortnight away is pure traffic for a calendar that will not change; twelve-hourly
 * polling on the morning of a match means a cancellation reaches people after they have already left
 * for the hall. Banding by distance to the next Event is what lets the quiet case be cheap without
 * making the case that matters slow.
 *
 * Four bands rather than a formula: a calendar client honours this as a *hint* at best — several
 * round it to their own schedule — so finer resolution would be precision nobody consumes, and four
 * named bands are four cases a test can state.
 *
 * Declared loosest first, which is also the order [before] walks them.
 */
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

        /**
         * The cadence for a feed whose soonest future Event starts at [nextEventStart], or [RELAXED]
         * when it has none.
         *
         * Each boundary belongs to the calmer band, so "exactly three days away" is still [RELAXED].
         * A start already in the past cannot arise — the feed only offers a future one — but resolves
         * to [IMMINENT] rather than wrapping round to the relaxed end of the table.
         */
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
