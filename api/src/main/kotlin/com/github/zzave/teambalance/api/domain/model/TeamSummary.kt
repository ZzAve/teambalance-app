package com.github.zzave.teambalance.api.domain.model

data class TeamSummary(
    val id: TeamId,
    val name: TeamName,
    val slug: Slug,
)
