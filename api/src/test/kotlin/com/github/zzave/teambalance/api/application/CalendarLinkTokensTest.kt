package com.github.zzave.teambalance.api.application

import com.github.zzave.teambalance.api.domain.model.CalendarLinkId
import com.github.zzave.teambalance.api.domain.model.CalendarToken
import com.github.zzave.teambalance.api.domain.model.TeamId
import io.kotest.matchers.collections.shouldHaveSize
import io.kotest.core.spec.style.FunSpec
import io.kotest.matchers.shouldBe
import io.kotest.matchers.shouldNotBe
import io.kotest.matchers.string.shouldMatch
import io.kotest.matchers.string.shouldNotContain
import java.util.Base64
import java.util.UUID

private fun tokens(salt: String = "calendar-salt", keySeed: Byte = 1) = CalendarLinkTokens(
    salt = salt,
    cipher = TokenCipher.fromBase64Key(
        Base64.getEncoder().encodeToString(ByteArray(32) { keySeed }),
        "teambalance.calendar-link.token-encryption-key",
    ),
)

class CalendarLinkTokensTest : FunSpec({

    val team = TeamId(UUID.randomUUID())
    val link = CalendarLinkId.random()

    test("a minted token survives conceal and reveal") {
        val tokens = tokens()
        val token = tokens.mint()
        tokens.reveal(tokens.conceal(token, team, link), team, link).value shouldBe token.value
    }

    test("the stored ciphertext does not contain the token") {
        val tokens = tokens()
        val token = tokens.mint()
        tokens.conceal(token, team, link).value shouldNotContain token.value
    }

    test("a minted token is 256 bits of base64url") {
        tokens().mint().value shouldMatch Regex("[A-Za-z0-9_-]{43}")
    }

    test("every mint is a different token") {
        val tokens = tokens()
        List(100) { tokens.mint().value }.toSet() shouldHaveSize 100
    }

    test("hashing is deterministic, so a presented token resolves the row it was stored as") {
        val tokens = tokens()
        val token = tokens.mint()
        tokens.hash(token.value) shouldBe tokens.hash(token.value)
    }

    test("the hash does not contain the token") {
        val tokens = tokens()
        val token = tokens.mint()
        tokens.hash(token.value).value shouldNotContain token.value
    }

    test("the same token under a different salt hashes differently") {
        val token = CalendarToken("a-fixed-token")
        tokens(salt = "one").hash(token.value) shouldNotBe tokens(salt = "two").hash(token.value)
    }

    test("a token concealed for one link reveals neither in another team nor in another link") {
        val tokens = tokens()
        val concealed = tokens.conceal(CalendarToken("a-fixed-token"), team, link)

        runCatching { tokens.reveal(concealed, TeamId(UUID.randomUUID()), link) }.isFailure shouldBe true
        runCatching { tokens.reveal(concealed, team, CalendarLinkId.random()) }.isFailure shouldBe true
    }

    test("a link stored without AAD no longer reveals, and reveals once rebound to its team and link") {
        val tokens = tokens()
        val legacy = legacyEncrypt(ByteArray(32) { 1 }, "a-link-stored-long-ago")

        runCatching { tokens.reveal(legacy, team, link) }.isFailure shouldBe true
        tokens.reveal(tokens.rebindLegacy(legacy, team, link)!!, team, link).value shouldBe "a-link-stored-long-ago"
    }

    test("a token concealed under one key cannot be revealed under another") {
        val token = CalendarToken("a-fixed-token")
        val concealed = tokens(keySeed = 1).conceal(token, team, link)
        runCatching { tokens(keySeed = 2).reveal(concealed, team, link) }.isFailure shouldBe true
    }
})
