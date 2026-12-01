package com.github.zzave.teambalance.api.domain.port

import com.github.zzave.teambalance.api.domain.model.Season

interface SeasonRepository {
    fun get(): Season
    fun save(season: Season): Season
}
