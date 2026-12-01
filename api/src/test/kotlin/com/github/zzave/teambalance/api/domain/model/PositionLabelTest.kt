package com.github.zzave.teambalance.api.domain.model

import io.kotest.assertions.throwables.shouldThrow
import io.kotest.core.spec.style.FunSpec
import io.kotest.matchers.shouldBe

class PositionLabelTest : FunSpec({

    test("accepts a label up to the cap, built directly") {
        PositionLabel("Setter").value shouldBe "Setter"
        PositionLabel("a".repeat(PositionLabel.MAX_LENGTH)).value.length shouldBe PositionLabel.MAX_LENGTH
    }

    test("renders as its bare value, so interpolated diagnostics stay readable") {
        PositionLabel("Libero").toString() shouldBe "Libero"
    }

    test("rejects a label over the cap however it is built") {
        shouldThrow<IllegalArgumentException> { PositionLabel("a".repeat(PositionLabel.MAX_LENGTH + 1)) }
    }

    test("accepts a blank label, which only a legacy row can be") {
        PositionLabel("").value shouldBe ""
    }
})
