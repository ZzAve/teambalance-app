package com.github.zzave.teambalance.api.domain.model

import io.kotest.core.spec.style.FunSpec
import io.kotest.matchers.shouldBe
import java.time.LocalDate

// Two Members that existed at the Member id migration (they carry their former Account id as legacyAccountId) and one
// that joined later (no legacy id). Every Member id differs from its Account id.
private val LISA_ACCOUNT = UserId.random()
private val TOM_ACCOUNT = UserId.random()
private val NEW_ACCOUNT = UserId.random()

private fun member(name: String, account: UserId, legacy: UserId?) = TeamMember(
    memberId = MemberId.random(),
    accountId = account,
    legacyAccountId = legacy,
    displayName = DisplayName(name),
    permission = Role.USER,
    positionId = null,
    position = null,
    onboarded = true,
)

private val LISA = member("Lisa", LISA_ACCOUNT, legacy = LISA_ACCOUNT)
private val TOM = member("Tom", TOM_ACCOUNT, legacy = TOM_ACCOUNT)
private val NEW = member("Nina", NEW_ACCOUNT, legacy = null)
private val MEMBERS = listOf(LISA, TOM, NEW)
private val STRANGER = MemberId.random()

private fun alias(owner: MemberId, name: String? = null, iban: String? = null) =
    PaymentAlias(PaymentAliasId.random(), owner, name?.let(PaymentAliasName::parse), iban?.let(Iban::parse))

private fun payment(
    name: String = "",
    iban: String? = null,
    description: String? = null,
    direction: PaymentDirection = PaymentDirection.IN,
) = Payment(
    PaymentId("1"), LocalDate.of(2026, 11, 1), PaymentName(name), Money(1_000), direction,
    iban?.let(Iban::parse), description?.let(::PaymentDescription),
)

private fun topUp(id: Any) = TopUpDescription.of("Setpoint VT", "Someone", id.toString())

private const val LISA_IBAN = "NL91ABNA0417164300"
private const val TOM_IBAN = "DE89370400440532013000"

class PaymentAttributionTest : FunSpec({

    val aliases = listOf(alias(LISA.memberId, name = "L. de Vries", iban = LISA_IBAN), alias(TOM.memberId, name = "Tom Bakker"))

    test("matches the IBAN") {
        PaymentAttribution.memberOf(payment(iban = "nl91 abna 0417 1643 00"), aliases, MEMBERS) shouldBe LISA.memberId
    }

    test("matches the name without regard to case or surrounding spaces") {
        PaymentAttribution.memberOf(payment(name = "  TOM BAKKER "), aliases, MEMBERS) shouldBe TOM.memberId
    }

    test("a top-up description holding a Member id resolves to that Member directly") {
        PaymentAttribution.memberOf(payment(name = "Someone Else", description = topUp(TOM.memberId)), emptyList(), MEMBERS) shouldBe
            TOM.memberId
        PaymentAttribution.memberOf(payment(description = topUp(NEW.memberId)), emptyList(), MEMBERS) shouldBe NEW.memberId
    }

    test("a top-up made before the Member id migration holds the Account id, and resolves through the legacy id") {
        PaymentAttribution.memberOf(payment(name = "Someone Else", description = topUp(TOM_ACCOUNT)), emptyList(), MEMBERS) shouldBe
            TOM.memberId
        PaymentAttribution.memberOf(payment(description = topUp(LISA_ACCOUNT)), emptyList(), MEMBERS) shouldBe LISA.memberId
    }

    test("the Account id of a Member created after the migration is not a legacy id and attributes to nobody") {
        PaymentAttribution.memberOf(payment(description = topUp(NEW_ACCOUNT)), emptyList(), MEMBERS) shouldBe null
    }

    test("a legacy id of a Member that is no longer on the Roster attributes to nobody") {
        PaymentAttribution.memberOf(payment(description = topUp(TOM_ACCOUNT)), emptyList(), listOf(LISA, NEW)) shouldBe null
    }

    test("a name matches whatever the capitals and the amount of white space") {
        PaymentAttribution.memberOf(payment(name = "tom \t  BAKKER"), aliases, MEMBERS) shouldBe TOM.memberId
    }

    test("a payment out is never attributed, whatever it matches") {
        val out = PaymentDirection.OUT
        PaymentAttribution.memberOf(payment(iban = LISA_IBAN, direction = out), aliases, MEMBERS) shouldBe null
        PaymentAttribution.memberOf(payment(name = "Tom Bakker", direction = out), aliases, MEMBERS) shouldBe null
        PaymentAttribution.memberOf(payment(description = topUp(TOM.memberId), direction = out), aliases, MEMBERS) shouldBe null
    }

    test("matches nothing: null") {
        PaymentAttribution.memberOf(payment(name = "Albert Heijn", iban = TOM_IBAN), aliases, MEMBERS) shouldBe null
    }

    test("a blank counterparty name matches no alias") {
        PaymentAttribution.memberOf(payment(name = "  "), aliases, MEMBERS) shouldBe null
    }

    test("the description wins over the IBAN and the name") {
        val signals = payment(name = "Tom Bakker", iban = TOM_IBAN, description = topUp(LISA.memberId))
        PaymentAttribution.memberOf(signals, aliases, MEMBERS) shouldBe LISA.memberId
    }

    test("the IBAN wins over the name") {
        PaymentAttribution.memberOf(payment(name = "Tom Bakker", iban = LISA_IBAN), aliases, MEMBERS) shouldBe LISA.memberId
    }

    test("a description that names a made-up id leaves the IBAN and the name to decide") {
        PaymentAttribution.memberOf(payment(name = "Tom Bakker", description = topUp(STRANGER)), aliases, MEMBERS) shouldBe TOM.memberId
    }

    test("a description naming a made-up id attributes to nobody") {
        PaymentAttribution.memberOf(payment(description = topUp(STRANGER)), aliases, MEMBERS) shouldBe null
    }

    test("a description that is not in the top-up format attributes to nobody") {
        PaymentAttribution.memberOf(payment(description = "Contributie ${LISA.memberId}"), aliases, MEMBERS) shouldBe null
        PaymentAttribution.memberOf(payment(description = "TeamBalance · Team · Name · not-a-uuid"), aliases, MEMBERS) shouldBe null
    }
})
