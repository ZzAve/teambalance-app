package com.github.zzave.teambalance.api.domain.model

import io.kotest.core.spec.style.FunSpec
import io.kotest.matchers.shouldBe
import io.kotest.matchers.shouldNotBe
import java.util.UUID

class EventIdTest : FunSpec({

    test("wrapping and unwrapping is lossless - the edges can convert either way") {
        val raw = UUID.randomUUID()

        EventId(raw).value shouldBe raw
    }

    test("equality is the wrapped UUID's, so an EventId works as a map key across a round trip") {
        val raw = UUID.randomUUID()

        EventId(raw) shouldBe EventId(raw)
        EventId(raw) shouldNotBe EventId(UUID.randomUUID())
        mapOf(EventId(raw) to "x").getValue(EventId(raw)) shouldBe "x"
    }

    test("random mints a fresh identity, so an event that has no row yet can name itself") {
        EventId.random() shouldNotBe EventId.random()
    }

    test("toString is the bare UUID, so interpolated messages stay readable") {
        val raw = UUID.randomUUID()

        "$raw" shouldBe EventId(raw).toString()
    }
})
