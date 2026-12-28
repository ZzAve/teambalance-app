package com.github.zzave.teambalance.api.domain.model

import io.kotest.core.spec.style.FunSpec
import io.kotest.matchers.shouldBe
import java.time.Instant

class AttendanceHistoryTest : FunSpec({
    val a = MemberId.random()
    val b = MemberId.random()
    val c = MemberId.random()

    fun change(minute: Long, state: AttendanceState, by: MemberId) =
        AttendanceChange(state, by, Instant.parse("2026-09-01T10:00:00Z").plusSeconds(minute * 60))

    test("only the same state by another setter is a confirmation, and the newest comes first") {
        val oldestFirst = listOf(
            change(0, AttendanceState.ATTENDING, a),
            change(1, AttendanceState.ATTENDING, b),
            change(2, AttendanceState.ABSENT, b),
            change(3, AttendanceState.NOT_RESPONDED, c),
            change(4, AttendanceState.ATTENDING, c),
        )

        oldestFirst.withConfirmations() shouldBe listOf(
            oldestFirst[4] to false,
            oldestFirst[3] to false,
            oldestFirst[2] to false,
            oldestFirst[1] to true,
            oldestFirst[0] to false,
        )
    }
})
