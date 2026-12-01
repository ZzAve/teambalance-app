package com.github.zzave.teambalance.api.domain.model


data class TeamMember(
    val userId: UserId,
    val displayName: DisplayName,
    val permission: Role,
    val positionId: PositionId?,
    val position: PositionLabel?,
    val onboarded: Boolean,
    val shirtNumber: ShirtNumber? = null,
    val photoVersion: PhotoVersion? = null,
)
