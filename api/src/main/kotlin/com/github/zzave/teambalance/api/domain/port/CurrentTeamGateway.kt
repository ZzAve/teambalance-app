package com.github.zzave.teambalance.api.domain.port

import com.github.zzave.teambalance.api.domain.model.TeamId

interface CurrentTeamGateway {
    fun requireCurrentTeamId(): TeamId

    fun findCurrentTeamId(): TeamId?
}
