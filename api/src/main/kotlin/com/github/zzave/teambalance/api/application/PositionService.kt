package com.github.zzave.teambalance.api.application

import com.github.zzave.teambalance.api.domain.exception.PositionLabelTakenException
import com.github.zzave.teambalance.api.domain.exception.PositionNotFoundException
import com.github.zzave.teambalance.api.domain.model.Position
import com.github.zzave.teambalance.api.domain.model.PositionId
import com.github.zzave.teambalance.api.domain.model.PositionKind
import com.github.zzave.teambalance.api.domain.model.PositionLabel
import com.github.zzave.teambalance.api.domain.model.TeamId
import com.github.zzave.teambalance.api.domain.model.UserId
import com.github.zzave.teambalance.api.domain.port.EventRepository
import com.github.zzave.teambalance.api.domain.port.EventTypeRepository
import com.github.zzave.teambalance.api.domain.model.PositionUsage
import com.github.zzave.teambalance.api.domain.model.UsageCount
import com.github.zzave.teambalance.api.domain.port.PositionRepository
import com.github.zzave.teambalance.api.domain.port.TeamMemberRepository

class PositionService(
    private val positionRepository: PositionRepository,
    private val eventTypeRepository: EventTypeRepository,
    private val eventRepository: EventRepository,
    private val teamMemberRepository: TeamMemberRepository,
    private val authorizationService: AuthorizationService,
) {
    fun listPositions(): List<Position> = positionRepository.list()

    fun createPosition(callerId: UserId, teamId: TeamId, rawLabel: String): Position {
        authorizationService.requireAdmin(callerId, teamId)
        val label = validLabel(rawLabel)
        requireUnique(label, excludingId = null)
        return positionRepository.create(label)
    }

    fun renamePosition(callerId: UserId, teamId: TeamId, id: PositionId, rawLabel: String): Position {
        authorizationService.requireAdmin(callerId, teamId)
        if (!positionRepository.exists(id)) throw PositionNotFoundException(id)
        val label = validLabel(rawLabel)
        requireUnique(label, excludingId = id)
        return positionRepository.rename(id, label)
    }

    fun setPositionKind(callerId: UserId, teamId: TeamId, id: PositionId, kind: PositionKind): Position {
        authorizationService.requireAdmin(callerId, teamId)
        if (!positionRepository.exists(id)) throw PositionNotFoundException(id)
        return positionRepository.setKind(id, kind)
    }

    fun positionUsage(callerId: UserId, teamId: TeamId, id: PositionId): PositionUsage {
        authorizationService.requireAdmin(callerId, teamId)
        if (!positionRepository.exists(id)) throw PositionNotFoundException(id)
        return PositionUsage(
            eventTypeCount = UsageCount(eventTypeRepository.countTargetsForPosition(id)),
            eventCount = UsageCount(eventRepository.countTargetsForPosition(id)),
            memberCount = UsageCount(teamMemberRepository.countByPosition(teamId, id)),
        )
    }

    fun deletePosition(callerId: UserId, teamId: TeamId, id: PositionId) {
        authorizationService.requireAdmin(callerId, teamId)
        if (!positionRepository.exists(id)) throw PositionNotFoundException(id)
        positionRepository.delete(id)
    }

    private fun validLabel(rawLabel: String): PositionLabel {
        val label = rawLabel.trim()
        require(label.isNotBlank()) { "Position label must not be blank" }
        return PositionLabel(label)
    }

    private fun requireUnique(label: PositionLabel, excludingId: PositionId?) {
        val taken = positionRepository.list()
            .any { it.id != excludingId && it.label.value.equals(label.value, ignoreCase = true) }
        if (taken) throw PositionLabelTakenException(label.value)
    }
}
