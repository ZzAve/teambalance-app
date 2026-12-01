package com.github.zzave.teambalance.api.domain.port

import com.github.zzave.teambalance.api.domain.model.AttendanceState
import com.github.zzave.teambalance.api.domain.model.DisplayName
import com.github.zzave.teambalance.api.domain.model.EventId
import com.github.zzave.teambalance.api.domain.model.PositionId
import com.github.zzave.teambalance.api.domain.model.ShirtNumber
import com.github.zzave.teambalance.api.domain.model.Substitute
import com.github.zzave.teambalance.api.domain.model.SubstituteAttendance
import com.github.zzave.teambalance.api.domain.model.SubstituteId
import com.github.zzave.teambalance.api.domain.model.UserId
import java.time.Instant

interface SubstituteRepository {
    /** Every Substitute of the current tenant, ordered by name. */
    fun list(): List<Substitute>

    fun create(name: DisplayName, positionId: PositionId?, createdBy: UserId): Substitute

    /**
     * Replaces the Substitute's name, Position and Shirt Number; null clears the Position or the number.
     * Null when they are gone.
     */
    fun update(id: SubstituteId, name: DisplayName, positionId: PositionId?, shirtNumber: ShirtNumber?): Substitute?

    /** Deletes the Substitute; the schema's ON DELETE CASCADE takes their attendance on every Event with them. */
    fun delete(id: SubstituteId)

    fun exists(id: SubstituteId): Boolean

    /** The number of Events the Substitute is on, past ones included. */
    fun countEvents(id: SubstituteId): Int

    /**
     * Adds the Substitute to the Event in [state], or moves them to it if already added. Returns
     * null when the Event does not exist.
     */
    fun setAttendance(
        eventId: EventId,
        substituteId: SubstituteId,
        state: AttendanceState,
        changedBy: UserId,
        at: Instant,
    ): SubstituteAttendance?

    /** Takes the Substitute off the Event. False when they were not on it. */
    fun removeAttendance(eventId: EventId, substituteId: SubstituteId): Boolean

    /** The Substitutes on each of [eventIds], in one query. An Event with none has no key. */
    fun findAttendanceByEventIds(eventIds: List<EventId>): Map<EventId, List<SubstituteAttendance>>
}
