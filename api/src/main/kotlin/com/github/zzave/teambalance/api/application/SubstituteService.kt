package com.github.zzave.teambalance.api.application

import com.github.zzave.teambalance.api.domain.exception.EventNotFoundException
import com.github.zzave.teambalance.api.domain.exception.PositionNotFoundException
import com.github.zzave.teambalance.api.domain.exception.SubstituteNameTakenException
import com.github.zzave.teambalance.api.domain.exception.SubstituteNotFoundException
import com.github.zzave.teambalance.api.domain.exception.SubstituteShirtNumberTakenException
import com.github.zzave.teambalance.api.domain.model.AttendanceState
import com.github.zzave.teambalance.api.domain.model.DisplayName
import com.github.zzave.teambalance.api.domain.model.EventId
import com.github.zzave.teambalance.api.domain.model.PositionId
import com.github.zzave.teambalance.api.domain.model.ShirtNumber
import com.github.zzave.teambalance.api.domain.model.Substitute
import com.github.zzave.teambalance.api.domain.model.SubstituteAttendance
import com.github.zzave.teambalance.api.domain.model.SubstituteId
import com.github.zzave.teambalance.api.domain.model.TeamId
import com.github.zzave.teambalance.api.domain.model.UsageCount
import com.github.zzave.teambalance.api.domain.model.UserId
import com.github.zzave.teambalance.api.domain.port.PositionRepository
import com.github.zzave.teambalance.api.domain.port.SubstituteRepository
import java.time.Clock

/**
 * The Team's Substitutes and calling them in for an Event (ADR-0033). Every write here is open to
 * any Member, which matches trust-based attendance editing (ADR-0003); only managing the list itself
 * (rename, change Position, remove) is an Admin action.
 */
class SubstituteService(
    private val substituteRepository: SubstituteRepository,
    private val positionRepository: PositionRepository,
    private val authorizationService: AuthorizationService,
    private val clock: Clock,
) {
    fun listSubstitutes(callerId: UserId, teamId: TeamId): List<Substitute> {
        authorizationService.requireMember(callerId, teamId)
        return substituteRepository.list()
    }

    fun createSubstitute(callerId: UserId, teamId: TeamId, rawName: String, positionId: PositionId?): Substitute {
        authorizationService.requireMember(callerId, teamId)
        val name = validName(rawName, excluding = null)
        requireKnownPosition(positionId)
        return substituteRepository.create(name, positionId, authorizationService.actorId(callerId, teamId))
    }

    fun updateSubstitute(
        callerId: UserId,
        teamId: TeamId,
        id: SubstituteId,
        rawName: String,
        positionId: PositionId?,
        shirtNumber: Int? = null,
    ): Substitute {
        authorizationService.requireAdmin(callerId, teamId)
        val name = validName(rawName, excluding = id)
        requireKnownPosition(positionId)
        val number = validShirtNumber(shirtNumber, excluding = id)
        return substituteRepository.update(id, name, positionId, number) ?: throw SubstituteNotFoundException(id)
    }

    fun substituteEventCount(callerId: UserId, teamId: TeamId, id: SubstituteId): UsageCount {
        authorizationService.requireAdmin(callerId, teamId)
        if (!substituteRepository.exists(id)) throw SubstituteNotFoundException(id)
        return UsageCount(substituteRepository.countEvents(id))
    }

    fun deleteSubstitute(callerId: UserId, teamId: TeamId, id: SubstituteId) {
        authorizationService.requireAdmin(callerId, teamId)
        if (!substituteRepository.exists(id)) throw SubstituteNotFoundException(id)
        substituteRepository.delete(id)
    }

    fun setAttendance(
        callerId: UserId,
        teamId: TeamId,
        eventId: EventId,
        substituteId: SubstituteId,
        state: AttendanceState,
    ): SubstituteAttendance {
        authorizationService.requireMember(callerId, teamId)
        require(state != AttendanceState.NOT_RESPONDED) { "A substitute is never Not Responded" }
        if (!substituteRepository.exists(substituteId)) throw SubstituteNotFoundException(substituteId)
        val actor = authorizationService.actorId(callerId, teamId)
        return substituteRepository.setAttendance(eventId, substituteId, state, actor, clock.instant())
            ?: throw EventNotFoundException(eventId)
    }

    fun removeAttendance(callerId: UserId, teamId: TeamId, eventId: EventId, substituteId: SubstituteId) {
        authorizationService.requireMember(callerId, teamId)
        if (!substituteRepository.removeAttendance(eventId, substituteId)) throw SubstituteNotFoundException(substituteId)
    }

    private fun validName(rawName: String, excluding: SubstituteId?): DisplayName {
        val name = rawName.trim()
        require(name.isNotBlank()) { "Substitute name must not be blank" }
        require(name.length <= MAX_NAME_LENGTH) { "Substitute name must be at most $MAX_NAME_LENGTH characters" }
        val taken = substituteRepository.list().any { it.id != excluding && it.name.value.equals(name, ignoreCase = true) }
        if (taken) throw SubstituteNameTakenException(name)
        return DisplayName(name)
    }

    // Unique among Substitutes only: a Substitute often wears a borrowed shirt, so a Member's number is
    // no reason to refuse (ADR-0038).
    private fun validShirtNumber(rawNumber: Int?, excluding: SubstituteId): ShirtNumber? {
        val number = rawNumber?.let(::ShirtNumber) ?: return null
        val taken = substituteRepository.list().any { it.id != excluding && it.shirtNumber == number }
        if (taken) throw SubstituteShirtNumberTakenException(number)
        return number
    }

    private fun requireKnownPosition(positionId: PositionId?) {
        if (positionId != null && !positionRepository.exists(positionId)) throw PositionNotFoundException(positionId)
    }

    private companion object {
        // The width of `substitutes.name`.
        const val MAX_NAME_LENGTH = 100
    }
}
