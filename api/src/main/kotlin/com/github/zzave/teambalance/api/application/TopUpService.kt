package com.github.zzave.teambalance.api.application

import com.github.zzave.teambalance.api.domain.exception.TopUpUnavailableException
import com.github.zzave.teambalance.api.domain.model.TeamId
import com.github.zzave.teambalance.api.domain.model.TopUpAmount
import com.github.zzave.teambalance.api.domain.model.TopUpDescription
import com.github.zzave.teambalance.api.domain.model.UserId
import com.github.zzave.teambalance.api.domain.port.BunqConnectionRepository
import com.github.zzave.teambalance.api.domain.port.MoneyPoolSettingsRepository
import com.github.zzave.teambalance.api.domain.port.TeamMemberRepository
import com.github.zzave.teambalance.api.domain.port.TeamRepository
import java.net.URLEncoder
import java.nio.charset.StandardCharsets

class TopUpService(
    private val settingsRepository: MoneyPoolSettingsRepository,
    private val connectionRepository: BunqConnectionRepository,
    private val teamRepository: TeamRepository,
    private val teamMemberRepository: TeamMemberRepository,
    private val authorizationService: AuthorizationService,
) {
    fun topUpLink(userId: UserId, teamId: TeamId, amount: TopUpAmount): String {
        authorizationService.requireNotUnderActAs()
        val link = settingsRepository.get().topUpLink ?: throw TopUpUnavailableException()
        connectionRepository.find()?.accountId ?: throw TopUpUnavailableException()
        val team = checkNotNull(teamRepository.findById(teamId)) { "Team $teamId has no row" }
        val member = checkNotNull(teamMemberRepository.findDisplayName(userId)) { "Member $userId has no display name" }
        val description = TopUpDescription.of(team.name.value, member.value, userId.toString())
        return "${link.value}/${amount.euros}/${percentEncode(description)}"
    }

    private fun percentEncode(text: String) =
        URLEncoder.encode(text, StandardCharsets.UTF_8).replace("+", "%20")
}
