package com.github.zzave.teambalance.api.domain.model


data class TeamMember(
    val memberId: MemberId,
    // The Account behind the Member (a login), so callers can tell who may act as this Member. Null for an
    // Accountless Member (ADR-0051).
    val accountId: UserId?,
    // The Account id this Member had before it got its own id. Set by migration V021 only; the id inside the
    // top-up descriptions of Bunq payments made before then (see PaymentAttribution).
    val legacyAccountId: UserId? = null,
    val displayName: DisplayName,
    // The member's *permission* within the team — the [Role] (USER/ADMIN) held in the
    // `team_members.role` column (CHECK IN ('USER','ADMIN')). This is access level, NOT the
    // volleyball position (see [position]). The two MUST NOT be conflated (PRD #8): permission
    // governs what a member may do; position is where they play.
    val permission: Role,
    val positionId: PositionId?,
    val position: PositionLabel?,
    val onboarded: Boolean,
    val shirtNumber: ShirtNumber? = null,
    val photoVersion: PhotoVersion? = null,
)
