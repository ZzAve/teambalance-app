package com.github.zzave.teambalance.api.domain.model

import io.kotest.core.spec.style.FunSpec
import io.kotest.matchers.shouldBe
import io.kotest.matchers.string.shouldNotContain

class CreationCodeTest : FunSpec() {
    init {
        test("toString masks the code so it cannot leak into a log line or a stack trace") {
            val code = CreationCode("K7QM-9FX4-P2HR")

            code.toString() shouldBe "CreationCode(****)"
            "code=$code" shouldNotContain "K7QM"
            code.value shouldBe "K7QM-9FX4-P2HR"
        }

        test("accepts any string, including seeded codes that do not match the minted shape") {
            CreationCode("E2E-CREATE-TEAM").value shouldBe "E2E-CREATE-TEAM"
            CreationCode("").value shouldBe ""
        }
    }
}
