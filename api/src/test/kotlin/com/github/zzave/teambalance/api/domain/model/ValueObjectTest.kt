package com.github.zzave.teambalance.api.domain.model

import io.kotest.core.spec.style.FunSpec
import io.kotest.matchers.shouldBe
import io.kotest.matchers.shouldNotBe
import java.util.UUID

class ValueObjectTest : FunSpec({

    test("a value object renders as its bare value, so interpolated diagnostics stay readable") {
        val uuid = UUID.randomUUID()

        AttendanceId(uuid).toString() shouldBe uuid.toString()
        EventTypeId(uuid).toString() shouldBe uuid.toString()
        PositionId(uuid).toString() shouldBe uuid.toString()
        UserId(uuid).toString() shouldBe uuid.toString()
        TeamId(uuid).toString() shouldBe uuid.toString()
        Email("speler@example.com").toString() shouldBe "speler@example.com"
        TokenHash("deadbeef").toString() shouldBe "deadbeef"
    }

    test("an identifier factory mints a fresh identity for a row that does not exist yet") {
        AttendanceId.random() shouldNotBe AttendanceId.random()
        UserId.random() shouldNotBe UserId.random()
    }

    test("InviteToken masks its plaintext in toString but still exposes it via value") {
        val token = InviteToken("s3cr3t-plaintext-invite-token")

        token.toString() shouldBe "InviteToken(****)"
        token.value shouldBe "s3cr3t-plaintext-invite-token"
    }
})
