package com.github.zzave.teambalance.api.application

import com.github.zzave.teambalance.api.domain.model.Season
import com.github.zzave.teambalance.api.domain.model.TeamId
import com.github.zzave.teambalance.api.domain.model.UserId
import com.github.zzave.teambalance.api.domain.port.SeasonRepository
import java.time.LocalDate
import java.util.UUID

class SeasonService(
    private val seasonRepository: SeasonRepository,
    private val authorizationService: AuthorizationService,
) {
    fun getSeason(): Season = seasonRepository.get()

    fun setSeason(callerId: UserId, teamId: TeamId, start: LocalDate?, end: LocalDate?): Season {
        authorizationService.requireAdmin(callerId, teamId)
        require(start == null || end == null || !end.isBefore(start)) {
            "Season end must not be before season start"
        }
        return seasonRepository.save(Season(start = start, end = end))
    }
}
