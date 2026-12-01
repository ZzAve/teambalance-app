package com.github.zzave.teambalance.api.domain.model


data class TeamMember(
    val userId: UserId,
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
