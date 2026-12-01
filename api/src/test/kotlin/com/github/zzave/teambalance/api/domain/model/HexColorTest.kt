package com.github.zzave.teambalance.api.domain.model

import io.kotest.assertions.throwables.shouldThrow
import io.kotest.core.spec.style.FunSpec
import io.kotest.matchers.shouldBe

class HexColorTest : FunSpec({

    test("accepts a six-digit hex triplet in either case") {
        HexColor("#249E6C").value shouldBe "#249E6C"
        HexColor("#abcdef").value shouldBe "#abcdef"
        HexColor("#000000").value shouldBe "#000000"
    }

    test("renders as its bare value, so interpolated diagnostics stay readable") {
        HexColor("#249E6C").toString() shouldBe "#249E6C"
    }

    test("rejects a value without the leading hash") {
        shouldThrow<IllegalArgumentException> { HexColor("249E6C") }
    }

    test("rejects shorthand, alpha and over-long triplets") {
        shouldThrow<IllegalArgumentException> { HexColor("#abc") }
        shouldThrow<IllegalArgumentException> { HexColor("#249E6CFF") }
    }

    test("rejects a non-hex digit and a named colour") {
        shouldThrow<IllegalArgumentException> { HexColor("#24ZZ6C") }
        shouldThrow<IllegalArgumentException> { HexColor("red") }
    }

    test("rejects a blank value") {
        shouldThrow<IllegalArgumentException> { HexColor("") }
        shouldThrow<IllegalArgumentException> { HexColor("   ") }
    }
})
