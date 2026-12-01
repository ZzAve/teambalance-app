package com.github.zzave.teambalance.api.interfaces

import com.github.zzave.teambalance.api.application.CalendarFeedService
import com.github.zzave.teambalance.api.domain.model.Slug
import org.springframework.beans.factory.annotation.Value
import org.springframework.http.CacheControl
import org.springframework.http.HttpHeaders
import org.springframework.http.HttpStatus
import org.springframework.http.MediaType
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.RequestHeader
import org.springframework.web.bind.annotation.RestController
import java.security.MessageDigest
import java.util.concurrent.TimeUnit

@RestController
class CalendarFeedController(
    private val calendarFeedService: CalendarFeedService,
    @param:Value("\${teambalance.frontend-base-url}") private val frontendBaseUrl: String,
) {
    @GetMapping("/api/calendar/{teamSlug}/{token}.ics")
    fun feed(
        @PathVariable teamSlug: String,
        @PathVariable token: String,
        @RequestHeader(value = HttpHeaders.IF_NONE_MATCH, required = false) ifNoneMatch: String?,
    ): ResponseEntity<String> {
        val feed = calendarFeedService.feed(Slug(teamSlug), token) ?: return ResponseEntity.notFound().build()
        val body = CalendarIcs.render(feed, frontendBaseUrl.trimEnd('/'))
        val eTag = "\"${sha256Hex(body)}\""

        val unchanged = ifNoneMatch?.split(',')?.any { it.trim() == eTag } == true
        return if (unchanged) notModified(eTag) else calendar(eTag, body)
    }

    private fun notModified(eTag: String): ResponseEntity<String> =
        revalidating(HttpStatus.NOT_MODIFIED, eTag).build()

    private fun calendar(eTag: String, body: String): ResponseEntity<String> =
        revalidating(HttpStatus.OK, eTag)
            .contentType(MediaType.parseMediaType("text/calendar;charset=UTF-8"))
            .body(body)

    private fun revalidating(status: HttpStatus, eTag: String) =
        ResponseEntity.status(status)
            .eTag(eTag)
            .cacheControl(CacheControl.maxAge(0, TimeUnit.SECONDS).cachePrivate())

    private fun sha256Hex(body: String): String =
        MessageDigest.getInstance("SHA-256")
            .digest(body.toByteArray())
            .joinToString("") { "%02x".format(it) }
}
