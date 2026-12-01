import { createFileRoute } from '@tanstack/react-router'
import { useEffect, useMemo, useState } from 'react'
import { useEvents, type Event } from '@shared/api/events'
import { useEventTypes } from '@shared/api/event-types'
import { usePendingAttendanceEvents, useSetAttendance } from '@shared/api/attendances'
import {
    useRemoveSubstituteAttendance,
    useSetSubstituteAttendance,
    usePendingSubstituteEvents,
} from '@shared/api/substitutes'
import { useCurrentUser } from '@shared/api/auth'
import { usePositions } from '@shared/api/positions'
import { useNow } from '@shared/lib/use-now'
import type { PositionRef } from '@entities/event/lib/lineup'
import { NextEventHero } from '@widgets/next-event-hero/ui/NextEventHero'
import { CreateEventSheet } from '@widgets/create-event/ui/CreateEventSheet'
import { useEventFiltersStore } from '@features/filter-event-types/model/event-filters-store'
import { useEventPanelStore } from '@features/event-panel-view/model/event-panel-store'
import { EventLineupPanel } from '@widgets/event-panel/ui/EventLineupPanel'
import { EventsPageView } from '@pages/events/ui/EventsPageView'
import { eventsPageContent } from '@pages/events/lib/events-page-content'
import { reconcileTypeIds } from '@features/filter-event-types/model/filter-preferences'
import { BulkAttendBar } from '@features/bulk-attend/ui/BulkAttendBar'
import { SubstitutePicker } from '@features/call-in-substitutes/ui/SubstitutePicker'

export const Route = createFileRoute('/t/$slug/')({
    component: EventListPage,
})

function EventListPage() {
    const {slug} = Route.useParams()
    const {
        showPast, hiddenTypeIds, activeStates, activeTurnouts,
        openTeam, setShowPast, toggleType, toggleState, toggleTurnout, clearFilters,
    } = useEventFiltersStore()
    const {defaultExpanded, setDefaultExpanded} = useEventPanelStore()
    const {data: events, isLoading, error} = useEvents(showPast)
    const {data: eventTypes} = useEventTypes()
    const isAdmin = useCurrentUser()?.role === 'ADMIN'
    const isActingAs = !!useCurrentUser()?.actAs

    useEffect(() => {
        openTeam(slug)
    }, [slug, openTeam])

    const now = useNow()

    const currentUserId = useCurrentUser()?.id ?? null
    const {mutate: setAttendance} = useSetAttendance()
    const pendingAttendanceEvents = usePendingAttendanceEvents()

    const respondFor = (eventId: string, userId: string, state: Event['myState']) =>
        setAttendance({eventId, userId, state})
    const [picker, setPicker] = useState<{eventId: string, position: PositionRef | null, open: boolean} | null>(null)
    const pickerEvent = events?.find(e => e.id === picker?.eventId) ?? null
    const setSubstituteAttendance = useSetSubstituteAttendance()
    const removeSubstituteAttendance = useRemoveSubstituteAttendance()
    const pendingSubstituteEvents = usePendingSubstituteEvents()

    const {data: positions} = usePositions()
    const positionOrder = positions?.map(p => p.label)
    const lineupPanel = (event: Event, {summary = true} = {}) => (
        <EventLineupPanel
            attendances={event.attendances}
            roster={event.roster}
            currentUserId={currentUserId}
            substitutes={event.substitutes}
            summary={summary}
            onRespond={(userId, state) => respondFor(event.id, userId, state)}
            onCallInSubstitutes={(position) => setPicker({eventId: event.id, position, open: true})}
            onSetSubstituteState={(substituteId, state) =>
                setSubstituteAttendance.mutate({eventId: event.id, substituteId, state})}
            onTakeOffSubstitute={(substituteId) =>
                removeSubstituteAttendance.mutate({eventId: event.id, substituteId})}
            substitutePending={pendingSubstituteEvents.includes(event.id)}
            positionOrder={positionOrder}
        />
    )

    const respond = (eventId: string, state: Event['myState']) => {
        if (!currentUserId) return
        respondFor(eventId, currentUserId, state)
    }

    const allTypeIds = useMemo(() => (eventTypes ?? []).map(t => t.id), [eventTypes])
    const activeTypeIds = useMemo(
        () => reconcileTypeIds(hiddenTypeIds, allTypeIds),
        [hiddenTypeIds, allTypeIds],
    )

    const {
        heroEvent, listEvents, bulkAttendEvents, showTurnout, resultCount, emptyMessage,
        isLoading: listLoading, error: listError,
    } = eventsPageContent({
        events,
        allTypeIds: eventTypes ? allTypeIds : undefined,
        activeTypeIds, activeStates, activeTurnouts,
        showPast, now, isLoading, error,
    })

    return (
        <>
        <EventsPageView
            createAction={isAdmin && <CreateEventSheet/>}
            hideCalendarLink={isActingAs}
            filters={{
                eventTypes: eventTypes ?? [],
                activeTypeIds,
                activeStates,
                activeTurnouts,
                showTurnout,
                showPast,
                resultCount,
                onToggleType: (typeId) => toggleType(typeId, allTypeIds),
                onToggleState: toggleState,
                onToggleTurnout: toggleTurnout,
                onToggleShowPast: setShowPast,
                onClearFilters: clearFilters,
            }}
            panelMenu={{
                defaultExpanded,
                onDefaultExpandedChange: setDefaultExpanded,
            }}
            heroEventId={heroEvent?.id}
            hero={heroEvent && (
                <NextEventHero
                    key={heroEvent.id}
                    event={heroEvent}
                    now={now}
                    defaultRosterOpen={defaultExpanded}
                    lineup={(event) => lineupPanel(event, {summary: false})}
                />
            )}
            bulkBar={<BulkAttendBar events={bulkAttendEvents}/>}
            list={{
                events: listEvents,
                onRespond: respond,
                pendingEventIds: pendingAttendanceEvents,
                currentUserId,
                defaultRosterOpen: defaultExpanded,
                rosterPanel: lineupPanel,
                isLoading: listLoading,
                error: listError,
                now,
                emptyMessage,
            }}
        />
        <SubstitutePicker
            open={picker?.open ?? false}
            event={pickerEvent}
            position={picker?.position}
            onClose={() => setPicker(current => current && {...current, open: false})}
        />
        </>
    )
}
