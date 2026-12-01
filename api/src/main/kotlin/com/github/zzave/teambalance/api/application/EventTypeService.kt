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

        // One call, one transaction: the reassignment and the archive commit together, so a failure
        // can never leave events pointing at a type that is already hidden from every picker.
        return eventTypeRepository.archive(id = id, migrateEventsTo = migrateEventsTo)
    }

    fun unarchiveEventType(callerId: UserId, teamId: TeamId, id: EventTypeId): EventType {
        authorizationService.requireAdmin(callerId, teamId)
        val existing = eventTypeRepository.findById(id) ?: throw EventTypeNotFoundException(id)
        if (!existing.archived) return existing
        // A name freed up while the type was archived may since have been taken by a new one.
        requireNameFree(existing.name, excludingId = existing.id)
        return eventTypeRepository.unarchive(id)
    }

    private fun requireNotBlank(name: EventTypeName) {
        require(name.value.isNotBlank()) { "Event type name must not be blank" }
    }

    // Archived types are included: two types may not share a name even when one of them is hidden,
    // or unarchiving would silently produce a duplicate the pickers cannot tell apart.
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

    // The foreign key on event_type_position_targets.position_id is what actually keeps an unknown
    // position out, but it would surface as a 500. This turns it into the declared 400
    // (UNKNOWN_ROSTER_POSITION) before the write is attempted. Takes no team id since ADR-0025 —
    // the tenant schema is the team.
    private fun requireKnownPositions(requirement: RosterRequirement) {
        if (requirement.positionTargets.isEmpty()) return
        requirement.requireKnownPositions(positionRepository.list().map { it.id }.toSet())
    }
}
