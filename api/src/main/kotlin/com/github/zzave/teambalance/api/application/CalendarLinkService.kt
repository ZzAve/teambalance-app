package com.github.zzave.teambalance.api.application

import com.github.zzave.teambalance.api.domain.exception.CalendarLinkLimitReachedException
import com.github.zzave.teambalance.api.domain.exception.CalendarLinkNotFoundException
import com.github.zzave.teambalance.api.domain.exception.NotUnderActAsException
import com.github.zzave.teambalance.api.domain.model.CalendarFeedUrl
import com.github.zzave.teambalance.api.domain.model.CalendarLink
import com.github.zzave.teambalance.api.domain.model.CalendarLinkId
import com.github.zzave.teambalance.api.domain.model.CalendarLinkLabel
import com.github.zzave.teambalance.api.domain.model.CalendarLinkOptions
import com.github.zzave.teambalance.api.domain.model.CalendarToken
import com.github.zzave.teambalance.api.domain.model.Slug
import com.github.zzave.teambalance.api.domain.model.TeamId
import com.github.zzave.teambalance.api.domain.model.UserId
import com.github.zzave.teambalance.api.domain.port.CalendarLinkRepository
import com.github.zzave.teambalance.api.domain.port.EventTypeRepository
import com.github.zzave.teambalance.api.domain.port.TeamRepository
import java.time.Clock
import java.time.Instant

/**
 * A calendar link as its owner sees it: everything but the secret, plus the one URL the secret is for.
 *
 * [url] is null only for a link whose token cannot be decrypted — what an encryption-key rotation
 * leaves behind.
 */
data class IssuedCalendarLink(
    val id: CalendarLinkId,
    val label: CalendarLinkLabel?,
    val createdAt: Instant,
    val expiresAt: Instant,
    val expired: Boolean,
    val url: CalendarFeedUrl?,
    val options: CalendarLinkOptions,
)

/**
 * Every operation is scoped to the *caller's own* links.
 *
 * Blocked entirely under **Act-as** ([NotUnderActAsException]) — see ADR-0039 §"Act-as".
 */
class CalendarLinkService(
    private val calendarLinkRepository: CalendarLinkRepository,
    private val teamRepository: TeamRepository,
    private val eventTypeRepository: EventTypeRepository,
    private val authorizationService: AuthorizationService,
    private val tokens: CalendarLinkTokens,
    private val clock: Clock,
    private val apiBaseUrl: String,
) {
    /** The caller's links in [teamId], newest first, expired ones included — the cap counts those. */
    fun listLinks(callerId: UserId, teamId: TeamId): List<IssuedCalendarLink> {
        requireOwnAccess(callerId, teamId)
        val slug = slugOf(teamId)
        val now = clock.instant()
        return calendarLinkRepository.findByUser(callerId).map { it.issued(teamId, slug, now) }
    }

    /**
     * Mints a link for the caller. Refused with a 409 once [CalendarLink.MAX_PER_MEMBER] exist, expired
     * ones counted.
     */
    fun createLink(
        callerId: UserId,
        teamId: TeamId,
        rawLabel: String?,
        options: CalendarLinkOptions,
    ): IssuedCalendarLink {
        requireOwnAccess(callerId, teamId)
        requireKnownEventTypes(options)

        val now = clock.instant()
        val token = tokens.mint()
        val id = CalendarLinkId.random()
        val link = CalendarLink(
            id = id,
            userId = callerId,
            tokenHash = tokens.hash(token.value),
            encryptedToken = tokens.conceal(token, teamId, id),
            label = CalendarLinkLabel.ofNullable(rawLabel),
            createdAt = now,
            expiresAt = now.plus(CalendarLink.TTL),
            options = options,
        )
        if (!calendarLinkRepository.saveWithinCap(link, CalendarLink.MAX_PER_MEMBER)) {
            throw CalendarLinkLimitReachedException(CalendarLink.MAX_PER_MEMBER)
        }
        return link.issued(teamId, slugOf(teamId), now, token)
    }

    /**
     * Replaces the label and options of one of the caller's own links (ADR-0040). The token, and so
     * the URL every subscribed calendar holds, stays the same: the feed changes in place on the next
     * refresh. Its expiry stays too, and it keeps the slot it already had under the cap.
     *
     * An expired link may be edited. Not the caller's, or not there, is the same 404 delete gives.
     */
    fun updateLink(
        callerId: UserId,
        teamId: TeamId,
        id: CalendarLinkId,
        rawLabel: String?,
        options: CalendarLinkOptions,
    ): IssuedCalendarLink {
        requireOwnAccess(callerId, teamId)
        requireKnownEventTypes(options)

        val updated = calendarLinkRepository.updateOwned(id, callerId, CalendarLinkLabel.ofNullable(rawLabel), options)
            ?: throw CalendarLinkNotFoundException(id)
        return updated.issued(teamId, slugOf(teamId), clock.instant())
    }

    /**
     * Deletes one of the caller's own links.
     *
     * A link that is not the caller's is reported as not found, indistinguishably from one that never
     * existed, so link ids cannot be probed.
     */
    fun deleteLink(callerId: UserId, teamId: TeamId, id: CalendarLinkId) {
        requireOwnAccess(callerId, teamId)
        if (!calendarLinkRepository.deleteOwned(id, callerId)) throw CalendarLinkNotFoundException(id)
    }

    private fun requireOwnAccess(callerId: UserId, teamId: TeamId) {
        authorizationService.requireNotUnderActAs()
        authorizationService.requireMember(callerId, teamId)
    }

    private fun requireKnownEventTypes(options: CalendarLinkOptions) {
        val requested = options.eventTypeIds ?: return
        val known = eventTypeRepository.findAll().map { it.id }.toSet()
        require(known.containsAll(requested)) { "Unknown event type" }
    }

    private fun slugOf(teamId: TeamId): Slug =
        teamRepository.findById(teamId)?.slug ?: error("Team $teamId has no platform record")

    private fun CalendarLink.issued(teamId: TeamId, slug: Slug, now: Instant, token: CalendarToken? = reveal(teamId)) =
        IssuedCalendarLink(
            id = id,
            label = label,
            createdAt = createdAt,
            expiresAt = expiresAt,
            expired = !isLiveAt(now),
            url = token?.let { CalendarFeedUrl("$apiBaseUrl/api/calendar/$slug/${it.value}.ics") },
            options = options,
        )

    private fun CalendarLink.reveal(teamId: TeamId): CalendarToken? = runCatching { tokens.reveal(encryptedToken, teamId, id) }.getOrNull()
}
