package com.github.zzave.teambalance.api.domain.exception

import com.github.zzave.teambalance.api.domain.model.BulletinPostId
import com.github.zzave.teambalance.api.domain.model.BunqAccountId
import com.github.zzave.teambalance.api.domain.model.CalendarLinkId
import com.github.zzave.teambalance.api.domain.model.EventId
import com.github.zzave.teambalance.api.domain.model.EventTypeId
import com.github.zzave.teambalance.api.domain.model.PaymentAliasId
import com.github.zzave.teambalance.api.domain.model.PaymentId
import com.github.zzave.teambalance.api.domain.model.PositionId
import com.github.zzave.teambalance.api.domain.model.ShirtNumber
import com.github.zzave.teambalance.api.domain.model.SubstituteId
import com.github.zzave.teambalance.api.domain.model.TeamId
import com.github.zzave.teambalance.api.domain.model.UserId
import java.util.UUID

sealed class TeambalanceException(message: String) : RuntimeException(message)

sealed class BadRequestException(message: String, val code: String) : TeambalanceException(message)

class InvalidTeamNameException(message: String) : BadRequestException(message, "INVALID_NAME")

class InvalidTeamRequestTextException(message: String, code: String) : BadRequestException(message, code)

class InvalidSlugException(message: String) : BadRequestException(message, "INVALID_SLUG")

class UnknownRosterPositionException(id: PositionId) :
    BadRequestException("Roster requirement names an unknown position: $id", "UNKNOWN_ROSTER_POSITION")

class MigrationTargetInvalidException(reason: String) :
    BadRequestException("Invalid migration target: $reason", "INVALID_MIGRATION_TARGET")

class EventTypeArchivedException(id: EventTypeId) :
    BadRequestException("Event type is archived: $id", "EVENT_TYPE_ARCHIVED")

class PhotoTooLargeException(maxBytes: Int) :
    BadRequestException("Photo is larger than $maxBytes bytes", "PHOTO_TOO_LARGE")

class InvalidPhotoException(message: String) : BadRequestException(message, "INVALID_PHOTO")

class ReceiptTooLargeException(maxBytes: Int) :
    BadRequestException("Receipt is larger than $maxBytes bytes", "RECEIPT_TOO_LARGE")

class InvalidReceiptException(message: String) : BadRequestException(message, "INVALID_RECEIPT")
class InvalidIbanException : BadRequestException("Not a valid IBAN", "INVALID_IBAN")

class InvalidPaymentAliasException(message: String) : BadRequestException(message, "INVALID_PAYMENT_ALIAS")

class MoneyPoolUnavailableException : TeambalanceException("Bunq is unavailable")

class MatchFeedUnavailableException(message: String, cause: Throwable? = null) : TeambalanceException(message) {
    init {
        cause?.let(::initCause)
    }
}

class InvalidMatchFeedUrlException : BadRequestException("Not a Nevobo poule programme feed", "INVALID_FEED_URL")

class UnknownFeedTeamException(teamName: String) :
    BadRequestException("Team '$teamName' plays no match in this feed", "UNKNOWN_FEED_TEAM")

sealed class NotFoundException(message: String) : TeambalanceException(message)

class PaymentNotFoundException(id: PaymentId) : NotFoundException("Payment not found: $id")

class PaymentAliasNotFoundException(id: PaymentAliasId) : NotFoundException("Payment alias not found: $id")

class EventNotFoundException(id: EventId) : NotFoundException("Event not found: $id")

class EventTypeNotFoundException(id: EventTypeId) : NotFoundException("EventType not found: $id")

class MemberNotFoundException(userId: UserId) : NotFoundException("Member not found: $userId")

class PositionNotFoundException(id: PositionId) : NotFoundException("Position not found: $id")

class SubstituteNotFoundException(id: SubstituteId) : NotFoundException("Substitute not found: $id")

class BulletinPostNotFoundException(id: BulletinPostId) : NotFoundException("Bulletin post not found: $id")

class PhotoNotFoundException(userId: UserId) : NotFoundException("No photo for $userId")

class NoPersonalPhotoException(userId: UserId) : NotFoundException("User $userId has no personal photo")

class CreationCodeNotFoundException(code: String) : NotFoundException("Creation code not found: $code")

class TeamRequestNotFoundException(id: UUID) : NotFoundException("Team request not found: $id")

class CalendarLinkNotFoundException(id: CalendarLinkId) : NotFoundException("Calendar link not found: $id")

class TeamNotFoundException(teamId: TeamId) : NotFoundException("Team not found: $teamId")

sealed class ForbiddenException(message: String, val code: String) : TeambalanceException(message)

class NotTeamAdminException(userId: UserId, teamId: TeamId) :
    ForbiddenException("User $userId is not an admin of team $teamId", "NOT_TEAM_ADMIN")

class InvalidCreationCodeException :
    ForbiddenException("Invalid creation code", "INVALID_CREATION_CODE")

class NoTeamMembershipException(userId: UserId) :
    ForbiddenException("User $userId has no active team membership", "NO_TEAM_MEMBERSHIP")

class NotPlatformAdminException(userId: UUID) :
    ForbiddenException("User $userId is not a platform admin", "NOT_PLATFORM_ADMIN")

class ActAsExpiredException(userId: UserId) :
    ForbiddenException("Act-as for user $userId has expired", "ACT_AS_EXPIRED")

class CannotChangeOwnRoleException(userId: UserId) :
    ForbiddenException("User $userId cannot elevate their own role", "CANNOT_SELF_PROMOTE")

class NotUnderActAsException :
    ForbiddenException("This is not available while acting as a team", "ACT_AS_NOT_PERMITTED")

class DemoTopUpLinkLockedException :
    ForbiddenException("The top-up link cannot be changed in the demo", "DEMO_TOP_UP_LINK_LOCKED")

class DemoPersonaProtectedException :
    ForbiddenException("The demo personas cannot be removed or change role", "DEMO_PERSONA_PROTECTED")

class DemoBunqConnectionLockedException :
    ForbiddenException("The Bunq connection cannot be disconnected in the demo", "DEMO_BUNQ_CONNECTION_LOCKED")

sealed class UnprocessableEntityException(message: String, val code: String) : TeambalanceException(message)

class EventOutsideSeasonException(start: java.time.LocalDate) :
    UnprocessableEntityException("Event start $start falls outside the configured season", "EVENT_OUTSIDE_SEASON")

class RecurrenceExceedsCapException(cap: Int) :
    UnprocessableEntityException(
        "Recurring series exceeds the cap of $cap events — shorten the range or thin the schedule",
        "RECURRENCE_EXCEEDS_CAP",
    )

class EmptyRecurrenceException :
    UnprocessableEntityException(
        "Recurring series generated no dates — pick at least one weekday that falls inside the range",
        "EMPTY_RECURRENCE",
    )

sealed class ConflictException(message: String, val code: String) : TeambalanceException(message)

class NameTakenException(name: String) :
    ConflictException("Display name '$name' is already taken in this team", "NAME_TAKEN")

class ShirtNumberTakenException(number: ShirtNumber) :
    ConflictException("Shirt number $number is already worn by another member of this team", "NUMBER_TAKEN")

class SubstituteShirtNumberTakenException(number: ShirtNumber) :
    ConflictException("Shirt number $number is already worn by another substitute", "NUMBER_TAKEN")

class MoneyPoolNotReadableException :
    ConflictException("The money pool is not connected", "MONEY_POOL_NOT_READABLE")

class PaymentNotClaimableException :
    ConflictException("This payment cannot be claimed", "PAYMENT_NOT_CLAIMABLE")

class PaymentAliasTakenException :
    ConflictException("Another payment alias in this team has this name or IBAN", "PAYMENT_ALIAS_TAKEN")

class LastAdminException(teamId: TeamId) :
    ConflictException("Team $teamId must keep at least one admin", "LAST_ADMIN")

class CalendarLinkLimitReachedException(max: Int) :
    ConflictException("You already have $max calendar links for this team; delete one first", "CALENDAR_LINK_LIMIT")

class PositionLabelTakenException(label: String) :
    ConflictException("Position '$label' already exists in this team", "POSITION_LABEL_TAKEN")

class SubstituteNameTakenException(name: String) :
    ConflictException("Substitute '$name' is already on this team's list", "SUBSTITUTE_NAME_TAKEN")

class EventTypeNameTakenException(name: String) :
    ConflictException("Event type '$name' already exists in this team", "EVENT_TYPE_NAME_TAKEN")

class CannotArchiveLastEventTypeException :
    ConflictException("A team must keep at least one active event type", "LAST_EVENT_TYPE")

class TeamSlugTakenException(slug: String) :
    ConflictException("A team with slug '$slug' already exists", "TEAM_SLUG_TAKEN")

class CreationCodeConsumedException(code: String) :
    ConflictException("Creation code '$code' has already been consumed", "CREATION_CODE_CONSUMED")

class TeamRequestPendingException :
    ConflictException(
        "You already have an open team request: one that is pending, or approved with a creation code you have not used yet",
        "TEAM_REQUEST_PENDING",
    )

class TeamRequestNotPendingException(id: UUID) :
    ConflictException("Team request $id is not pending", "TEAM_REQUEST_NOT_PENDING")

class PlatformAdminHasMembershipException(userId: UserId) :
    ConflictException(
        "Platform admin $userId holds an active team membership; use a separate, teamless account to act as a team",
        "PLATFORM_ADMIN_HAS_MEMBERSHIP",
    )

class TopUpUnavailableException : NotFoundException("Top-up is not available for this team")

class BunqConnectDisabledException : NotFoundException("Connecting Bunq is not available")

class BunqNotConnectedException : NotFoundException("This team has not connected Bunq")

class ExpenseNotFoundException(paymentId: PaymentId) : NotFoundException("No expense $paymentId in the money pool")

class ReceiptNotFoundException(paymentId: PaymentId) : NotFoundException("No receipt for payment $paymentId")

class BunqConnectionChangedException :
    NotFoundException("The connection changed while you were picking; reload and try again.")

class UnknownBunqAccountException(id: BunqAccountId) :
    BadRequestException("Bunq account not in the grant: $id", "UNKNOWN_BUNQ_ACCOUNT")

class BunqGrantRejectedException : UnprocessableEntityException("The stored Bunq grant cannot be used", "BUNQ_REJECTED")
