package com.github.zzave.teambalance.api.application

import com.github.zzave.teambalance.api.domain.exception.CannotArchiveLastEventTypeException
import com.github.zzave.teambalance.api.domain.exception.EventTypeNameTakenException
import com.github.zzave.teambalance.api.domain.exception.EventTypeNotFoundException
import com.github.zzave.teambalance.api.domain.exception.MigrationTargetInvalidException
import com.github.zzave.teambalance.api.domain.model.EventType
import com.github.zzave.teambalance.api.domain.model.EventTypeId
import com.github.zzave.teambalance.api.domain.model.EventTypeName
import com.github.zzave.teambalance.api.domain.model.HexColor
import com.github.zzave.teambalance.api.domain.model.RosterRequirement
import com.github.zzave.teambalance.api.domain.model.TeamId
import com.github.zzave.teambalance.api.domain.model.UserId
import com.github.zzave.teambalance.api.domain.port.EventTypeRepository
import com.github.zzave.teambalance.api.domain.port.PositionRepository

class EventTypeService(
    private val eventTypeRepository: EventTypeRepository,
    private val positionRepository: PositionRepository,
    private val authorizationService: AuthorizationService,
) {
    fun findAll(includeArchived: Boolean = false): List<EventType> =
        eventTypeRepository.findAll().filter { includeArchived || !it.archived }

    fun findById(id: EventTypeId): EventType? = eventTypeRepository.findById(id)

    fun createEventType(
        callerId: UserId,
        teamId: TeamId,
        name: EventTypeName,
        color: HexColor?,
        rosterDefault: RosterRequirement,
    ): EventType {
        authorizationService.requireAdmin(callerId, teamId)
        requireNotBlank(name)
        requireNameFree(name, excludingId = null)
        requireKnownPositions(rosterDefault)
        return eventTypeRepository.create(name = name, color = color, rosterDefault = rosterDefault)
    }

    fun updateEventType(
        callerId: UserId,
        teamId: TeamId,
        id: EventTypeId,
        name: EventTypeName,
        color: HexColor?,
        rosterDefault: RosterRequirement,
    ): EventType {
        authorizationService.requireAdmin(callerId, teamId)
        val existing = eventTypeRepository.findById(id) ?: throw EventTypeNotFoundException(id)
        requireNotBlank(name)
        requireNameFree(name, excludingId = existing.id)
        requireKnownPositions(rosterDefault)
        return eventTypeRepository.update(id = id, name = name, color = color, rosterDefault = rosterDefault)
    }

    fun archiveEventType(
        callerId: UserId,
        teamId: TeamId,
        id: EventTypeId,
        migrateEventsTo: EventTypeId?,
    ): EventType {
        authorizationService.requireAdmin(callerId, teamId)
        val target = eventTypeRepository.findById(id) ?: throw EventTypeNotFoundException(id)
        if (target.archived) return target

        val remainingActive = findAll().filterNot { it.id == id }
        if (remainingActive.isEmpty()) throw CannotArchiveLastEventTypeException()
        migrateEventsTo?.let { requireValidMigrationTarget(it, from = id, activeTypes = remainingActive) }

        return eventTypeRepository.archive(id = id, migrateEventsTo = migrateEventsTo)
    }

    fun unarchiveEventType(callerId: UserId, teamId: TeamId, id: EventTypeId): EventType {
        authorizationService.requireAdmin(callerId, teamId)
        val existing = eventTypeRepository.findById(id) ?: throw EventTypeNotFoundException(id)
        if (!existing.archived) return existing
        requireNameFree(existing.name, excludingId = existing.id)
        return eventTypeRepository.unarchive(id)
    }

    private fun requireNotBlank(name: EventTypeName) {
        require(name.value.isNotBlank()) { "Event type name must not be blank" }
    }

    private fun requireNameFree(name: EventTypeName, excludingId: EventTypeId?) {
        val taken = eventTypeRepository.findAll()
            .any { it.id != excludingId && it.name.value.equals(name.value, ignoreCase = true) }
        if (taken) throw EventTypeNameTakenException(name.value)
    }

    private fun requireValidMigrationTarget(target: EventTypeId, from: EventTypeId, activeTypes: List<EventType>) {
        if (target == from) throw MigrationTargetInvalidException("an event type cannot be migrated to itself")
        if (activeTypes.none { it.id == target }) {
            throw MigrationTargetInvalidException("the migration target must be an active event type")
        }
    }

    private fun requireKnownPositions(requirement: RosterRequirement) {
        if (requirement.positionTargets.isEmpty()) return
        requirement.requireKnownPositions(positionRepository.list().map { it.id }.toSet())
    }
}
