package com.github.zzave.teambalance.api.interfaces

import com.github.zzave.teambalance.api.domain.exception.BadRequestException
import com.github.zzave.teambalance.api.domain.exception.BunqUnavailableException
import com.github.zzave.teambalance.api.domain.exception.ConflictException
import com.github.zzave.teambalance.api.domain.exception.ForbiddenException
import com.github.zzave.teambalance.api.domain.exception.MatchFeedUnavailableException
import com.github.zzave.teambalance.api.domain.exception.MoneyPoolUnavailableException
import com.github.zzave.teambalance.api.domain.exception.NotFoundException
import com.github.zzave.teambalance.api.domain.exception.TeambalanceException
import com.github.zzave.teambalance.api.domain.exception.UnprocessableEntityException
import com.github.zzave.teambalance.api.domain.exception.UnauthenticatedException
import org.slf4j.LoggerFactory
import org.springframework.http.HttpStatus
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.ExceptionHandler
import org.springframework.web.bind.annotation.RestControllerAdvice
import tools.jackson.core.JacksonException
import tools.jackson.core.exc.StreamReadException
import tools.jackson.databind.DatabindException
import tools.jackson.databind.exc.MismatchedInputException
import java.time.format.DateTimeParseException

@RestControllerAdvice
@Suppress("TooManyFunctions")
class GlobalExceptionHandler {

    private val log = LoggerFactory.getLogger(GlobalExceptionHandler::class.java)

    @ExceptionHandler(UnauthenticatedException::class)
    fun handleUnauthenticated(ex: UnauthenticatedException): ResponseEntity<Map<String, String>> =
        ResponseEntity.status(HttpStatus.UNAUTHORIZED)
            .body(mapOf("error" to (ex.message ?: "Unauthorized")))

    @ExceptionHandler(NotFoundException::class)
    fun handleNotFound(ex: NotFoundException): ResponseEntity<Map<String, String>> =
        ResponseEntity.status(HttpStatus.NOT_FOUND)
            .body(mapOf("error" to (ex.message ?: "Not found")))

    @ExceptionHandler(ForbiddenException::class)
    fun handleForbidden(ex: ForbiddenException): ResponseEntity<Map<String, String>> =
        ResponseEntity.status(HttpStatus.FORBIDDEN)
            .body(mapOf("error" to (ex.message ?: "Forbidden"), "code" to ex.code))

    @ExceptionHandler(ConflictException::class)
    fun handleConflict(ex: ConflictException): ResponseEntity<Map<String, String>> =
        ResponseEntity.status(HttpStatus.CONFLICT)
            .body(mapOf("error" to (ex.message ?: "Conflict"), "code" to ex.code))

    @ExceptionHandler(MoneyPoolUnavailableException::class, MatchFeedUnavailableException::class)
    fun handleUnavailable(ex: TeambalanceException): ResponseEntity<Map<String, String>> =
        ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).body(mapOf("error" to (ex.message ?: "Unavailable")))

    // The message can hold a slice of Bunq's raw response body or an account id: logged here, never sent.
    @ExceptionHandler(BunqUnavailableException::class)
    fun handleBunqUnavailable(ex: BunqUnavailableException): ResponseEntity<Map<String, String>> {
        log.warn("Bunq unavailable: {}: {}", ex.javaClass.simpleName, ex.message)
        return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).body(mapOf("error" to "Bunq is unavailable"))
    }

    @ExceptionHandler(UnprocessableEntityException::class)
    fun handleUnprocessableEntity(ex: UnprocessableEntityException): ResponseEntity<Map<String, String>> =
        ResponseEntity.status(HttpStatus.UNPROCESSABLE_ENTITY)
            .body(mapOf("error" to (ex.message ?: "Unprocessable"), "code" to ex.code))

    // More specific than the generic TeambalanceException handler below (Spring resolves the closest
    // match), so a field-placeable 400 carries its `code` discriminator; codeless 400s fall through.
    @ExceptionHandler(BadRequestException::class)
    fun handleBadRequest(ex: BadRequestException): ResponseEntity<Map<String, String>> =
        ResponseEntity.status(HttpStatus.BAD_REQUEST)
            .body(mapOf("error" to (ex.message ?: "Invalid request"), "code" to ex.code))

    @ExceptionHandler(TeambalanceException::class)
    fun handleTeambalanceException(ex: TeambalanceException): ResponseEntity<Map<String, String>> =
        ResponseEntity.status(HttpStatus.BAD_REQUEST)
            .body(mapOf("error" to (ex.message ?: "Invalid request")))

    @ExceptionHandler(IllegalArgumentException::class)
    fun handleIllegalArgument(ex: IllegalArgumentException): ResponseEntity<Map<String, String>> =
        ResponseEntity.status(HttpStatus.BAD_REQUEST)
            .body(mapOf("error" to (ex.message ?: "Invalid request")))

    // The generated request parsing reports a missing required query parameter as an
    // IllegalStateException, the same type a server fault has. Only an exception raised by that
    // parsing is a client error (400); any other IllegalStateException stays unhandled (500).
    // The 400 is logged at ERROR, so it reaches error tracking: a client that leaves out a required
    // parameter is a bug in our own SPA, or a caller we want to know about.
    @ExceptionHandler(IllegalStateException::class)
    fun handleIllegalState(ex: IllegalStateException): ResponseEntity<Map<String, String>> {
        if (!ex.isRaisedByGeneratedRequestParsing()) throw ex
        log.error("Request rejected: a required parameter is missing", ex)
        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
            .body(mapOf("error" to (ex.message ?: "Invalid request")))
    }

    @ExceptionHandler(DateTimeParseException::class)
    fun handleDateTimeParse(ex: DateTimeParseException): ResponseEntity<Map<String, String>> =
        ResponseEntity.status(HttpStatus.BAD_REQUEST)
            .body(mapOf("error" to "Invalid date/time format: ${ex.parsedString}"))

    // Wirespec deserializes request bodies directly, so a malformed body (missing required field,
    // null for a non-null property, wrong type) throws a raw Jackson MismatchedInputException that
    // would otherwise escape as a 500. It is a client error — map it to 400. MismatchedInputException
    // is thrown only on the read/deserialization path, so this never mislabels a response-write failure.
    // An enum value the contract does not name ("DE" for a Language) fails inside Wirespec's enum
    // deserializer as a plain DatabindException instead; that one is a client error only when it was
    // raised while reading a request body, so a DatabindException from writing a response stays a 500.
    // A body that is not JSON at all (truncated, stray token) fails in the parser before any binding, as a
    // StreamReadException. Here that is a client error because the outbound adapters that parse external
    // JSON (the Bunq gateway) wrap their own parsing failures in BunqUnavailableException.
    @ExceptionHandler(DatabindException::class, StreamReadException::class)
    fun handleMalformedRequestBody(ex: JacksonException): ResponseEntity<Map<String, String>> {
        val readingBody = ex is StreamReadException ||
            ex is MismatchedInputException ||
            ex.stackTrace.any { it.methodName == "deserializeBody" }
        if (!readingBody) throw ex
        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
            .body(mapOf("error" to "Malformed or invalid request body"))
    }
}

private const val GENERATED_PACKAGE = "com.github.zzave.teambalance.api.interfaces.generated."

private fun Throwable.isRaisedByGeneratedRequestParsing(): Boolean =
    stackTrace.firstOrNull()?.let {
        it.methodName == "fromRawRequest" && it.className.startsWith(GENERATED_PACKAGE)
    } == true
