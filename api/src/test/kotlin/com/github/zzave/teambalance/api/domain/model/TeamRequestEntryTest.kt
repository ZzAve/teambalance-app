package com.github.zzave.teambalance.api.domain.model

import com.github.zzave.teambalance.api.domain.exception.InvalidTeamRequestTextException
import com.github.zzave.teambalance.api.domain.exception.InvalidTeamNameException
import com.github.zzave.teambalance.api.domain.exception.TeamRequestNotPendingException
import io.kotest.assertions.throwables.shouldThrow
import io.kotest.core.spec.style.FunSpec
import io.kotest.matchers.shouldBe
import java.time.Instant
import java.util.UUID

class TeamRequestEntryTest : FunSpec() {
    init {
        test("purpose is trimmed") {
            TeamRequestPurpose("  Volleyball  ").value shouldBe "Volleyball"
        }

        test("a blank purpose is rejected with INVALID_PURPOSE") {
            shouldThrow<InvalidTeamRequestTextException> { TeamRequestPurpose("   ") }.code shouldBe
                "INVALID_PURPOSE"
        }

        test("a purpose of 1000 characters is accepted, 1001 is rejected") {
            TeamRequestPurpose("a".repeat(1000)).value.length shouldBe 1000
            shouldThrow<InvalidTeamRequestTextException> { TeamRequestPurpose("a".repeat(1001)) }
        }

        test("a blank or missing reason is no reason, a long one is rejected with INVALID_REASON") {
            TeamRequestReason.ofOrNull(null) shouldBe null
            TeamRequestReason.ofOrNull("  ") shouldBe null
            TeamRequestReason.ofOrNull(" too busy ")?.value shouldBe "too busy"
            TeamRequestReason.ofOrNull("a".repeat(500))?.value?.length shouldBe 500
            shouldThrow<InvalidTeamRequestTextException> { TeamRequestReason.ofOrNull("a".repeat(501)) }.code shouldBe
                "INVALID_REASON"
        }

        test("the team name follows the TeamNaming rules") {
            TeamNaming.validatedName("  Spikers ").value shouldBe "Spikers"
            shouldThrow<InvalidTeamNameException> { TeamNaming.validatedName("  ") }
            shouldThrow<InvalidTeamNameException> { TeamNaming.validatedName("a".repeat(101)) }
        }

        val now = Instant.parse("2026-01-10T00:00:00Z")
        fun code(expiresAt: Instant?, consumedAt: Instant? = null) =
            TeamCreationCode(CreationCode("X"), now, expiresAt, consumedAt, null, null)
        fun request(state: TeamRequestState) = TeamRequestEntry(
            id = UUID.randomUUID(),
            requesterId = UserId.random(),
            requesterEmail = Email("a@b.nl"),
            teamName = TeamName("T"),
            purpose = TeamRequestPurpose("p"),
            requestedAt = now,
            state = state,
        )
        val usable = code(now.plusSeconds(1))
        val reason = TeamRequestReason.ofOrNull("busy")

        test("a pending request can be approved with the minted code") {
            request(TeamRequestState.Pending).approve(now, usable) shouldBe TeamRequestState.Approved(now, usable)
        }

        test("a pending request can be rejected with or without a reason") {
            request(TeamRequestState.Pending).reject(now, reason) shouldBe TeamRequestState.Rejected(now, reason)
            request(TeamRequestState.Pending).reject(now, null) shouldBe TeamRequestState.Rejected(now, null)
        }

        test("an approved request can be neither approved nor rejected again") {
            val approved = request(TeamRequestState.Approved(now, usable))
            shouldThrow<TeamRequestNotPendingException> { approved.approve(now, usable) }
            shouldThrow<TeamRequestNotPendingException> { approved.reject(now, reason) }
        }

        test("a rejected request can be neither approved nor rejected again") {
            val rejected = request(TeamRequestState.Rejected(now, null))
            shouldThrow<TeamRequestNotPendingException> { rejected.approve(now, usable) }
            shouldThrow<TeamRequestNotPendingException> { rejected.reject(now, reason) }
        }

        test("a request is open while pending, or approved with a usable code") {
            TeamRequestState.Pending.isOpen(now) shouldBe true
            TeamRequestState.Approved(now, usable).isOpen(now) shouldBe true
            TeamRequestState.Approved(now, code(now)).isOpen(now) shouldBe false
            TeamRequestState.Approved(now, code(null, consumedAt = now)).isOpen(now) shouldBe false
            TeamRequestState.Rejected(now, reason).isOpen(now) shouldBe false
        }

        test("the code is usable only while unconsumed and unexpired") {
            TeamRequestState.Approved(now, code(now.plusSeconds(1))).usableCode(now) shouldBe CreationCode("X")
            TeamRequestState.Approved(now, code(null)).usableCode(now) shouldBe CreationCode("X")
            TeamRequestState.Approved(now, code(now)).usableCode(now) shouldBe null
            TeamRequestState.Approved(now, code(now.plusSeconds(1), consumedAt = now)).usableCode(now) shouldBe null
            TeamRequestState.Approved(now, null).usableCode(now) shouldBe null
            TeamRequestState.Pending.usableCode(now) shouldBe null
            TeamRequestState.Rejected(now, null).usableCode(now) shouldBe null
        }
    }
}
