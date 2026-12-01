package com.github.zzave.teambalance.api.domain.model

@JvmInline
value class CalendarNameSuffix(val value: String) {
    init {
        require(value.length <= MAX_LENGTH) { "A calendar name suffix may be at most $MAX_LENGTH characters" }
        require(value.isNotBlank()) { "A calendar name suffix may not be blank" }
    }

    override fun toString(): String = value

    companion object {
        const val MAX_LENGTH = 30

        fun ofNullable(raw: String?): CalendarNameSuffix? = raw?.trim()?.takeIf { it.isNotBlank() }?.let(::CalendarNameSuffix)
    }
}

data class CalendarLinkOptions(
    val attendanceStates: Set<AttendanceState> = AttendanceState.entries.toSet(),
    val eventTypeIds: Set<EventTypeId>? = null,
    val showAttendancePrefix: Boolean = true,
    val calendarNameSuffix: CalendarNameSuffix? = null,
) {
    init {
        require(attendanceStates.isNotEmpty()) { "A calendar link must include at least one attendance state" }
        require(eventTypeIds == null || eventTypeIds.isNotEmpty()) {
            "A calendar link's event types must be every type or at least one"
        }
    }

    fun includes(type: EventTypeId, state: AttendanceState): Boolean =
        state in attendanceStates && (eventTypeIds == null || type in eventTypeIds)
}
