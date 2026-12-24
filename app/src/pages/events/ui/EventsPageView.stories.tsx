import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { Plus } from 'lucide-react'
import { expect, fn, waitFor, within } from 'storybook/test'
import type { Event } from '@shared/api/events'
import { Button } from '@shared/ui/button'
import { makeAttendee, makeEvent, makeEventType, makeRoster, NO_ROSTER } from '@shared/testing/event-fixtures'
import { Stack } from '@shared/testing/stack'
import { appColumn } from '@shared/testing/app-column-decorator'
import { withRouter } from '@shared/testing/router-decorator'
import type { AttendanceState } from '@features/attendance-toggle/ui/AttendanceToggle'
import { ALL_ATTENDANCE_STATES } from '@entities/event/lib/attendance-states'
import { ALL_TURNOUT_BUCKETS, type TurnoutBucket } from '@features/filter-event-types/model/turnout'
import { toggleTypeSelection } from '@features/filter-event-types/model/toggleTypeSelection'
import { BulkAttendBarView } from '@features/bulk-attend/ui/BulkAttendBarView'
import { groupByType } from '@features/bulk-attend/lib/group-by-type'
import { NextEventHeroView } from '@widgets/next-event-hero/ui/NextEventHeroView'
import { EventLineupPanel } from '@widgets/event-panel/ui/EventLineupPanel'
import { appShell } from '../../../../storybook-support/app-shell-decorator'
import { dutchMode, pageModes } from '../../../../.storybook/modes'
import { eventsPageContent } from '../lib/events-page-content'
import { EventsPageView } from './EventsPageView'

const NOW = new Date(2026, 7, 10, 9, 0) // Monday 10 August 2026, 09:00 local
const at = (day: number, month = 7, hour = 20) => new Date(2026, month, day, hour, 0).toISOString()

const TRAINING = makeEventType({ id: 'et-1', name: 'Training', color: '#249E6C' })
const MATCH = makeEventType({ id: 'et-2', name: 'Match', color: '#225C9C' })
const SOCIAL = makeEventType({ id: 'et-3', name: 'Social', color: '#D9A23B' })
const TOURNAMENT = makeEventType({ id: 'et-4', name: 'Tournament', color: '#7B5EA7' })
const EVENT_TYPES = [TRAINING, MATCH, SOCIAL, TOURNAMENT]
const summary = (type: typeof TRAINING) => ({ id: type.id, name: type.name, color: type.color })

const TEAM = [
  makeAttendee('u-me', 'Julius', 'Setter'),
  makeAttendee('u-2', 'Sanne', 'Setter'),
  makeAttendee('u-3', 'Lars', 'Libero'),
  makeAttendee('u-4', 'Sofia', 'Middle', { state: 'MAYBE' }),
  makeAttendee('u-5', 'Tim', 'Middle', { state: 'ABSENT' }),
  makeAttendee('u-6', 'Noor', 'Unassigned', { state: 'NOT_RESPONDED' }),
]

const HERO_EVENT = makeEvent({
  id: 'evt-hero',
  eventType: summary(TRAINING),
  title: 'Training — Court 2',
  startTime: at(12),
  endTime: at(12, 7, 22),
  location: 'Sporthal De Toekomst',
  attendances: TEAM,
  attendanceSummary: { attending: 3, maybe: 1, absent: 1, notResponded: 1, roleBreakdown: [] },
  roster: makeRoster(),
})

const EVENTS: Event[] = [
  HERO_EVENT,
  makeEvent({
    id: 'evt-match',
    eventType: summary(MATCH),
    title: 'League Match vs Smash United',
    startTime: at(15),
    endTime: at(15, 7, 22),
    location: 'Sporthal Oost',
    myState: 'ATTENDING',
    attendances: TEAM,
    roster: makeRoster({
      state: 'LINEUP_SET',
      totalAttending: 5,
      positions: [
        { id: 'pos-setter', label: 'Setter', required: 2, attending: 2, kind: 'PLAYING' },
        { id: 'pos-libero', label: 'Libero', required: 1, attending: 1, kind: 'PLAYING' },
        { id: 'pos-middle', label: 'Middle', required: 2, attending: 2, kind: 'PLAYING' },
      ],
    }),
  }),
  makeEvent({
    id: 'evt-training-2',
    eventType: summary(TRAINING),
    title: 'Training — Court 1',
    startTime: at(19),
    endTime: at(19, 7, 22),
    attendances: TEAM,
    roster: makeRoster({
      state: 'CRITICAL',
      totalAttending: 3,
      positions: [
        { id: 'pos-setter', label: 'Setter', required: 2, attending: 2, kind: 'PLAYING' },
        { id: 'pos-libero', label: 'Libero', required: 1, attending: 0, kind: 'PLAYING' },
        { id: 'pos-middle', label: 'Middle', required: 2, attending: 1, kind: 'PLAYING' },
      ],
    }),
  }),
  makeEvent({
    id: 'evt-social',
    eventType: summary(SOCIAL),
    title: 'Season kick-off drinks',
    startTime: at(22),
    endTime: at(22, 7, 23),
    location: 'Café De Zon',
    attendances: TEAM,
    attendanceSummary: { attending: 8, maybe: 0, absent: 0, notResponded: 3, roleBreakdown: [] },
    roster: { ...NO_ROSTER, totalAttending: 8 },
  }),
  makeEvent({
    id: 'evt-tournament',
    eventType: summary(TOURNAMENT),
    title: 'Beach tournament Scheveningen',
    startTime: at(5, 8, 10),
    endTime: at(5, 8, 18),
    myState: 'MAYBE',
    attendances: TEAM,
    roster: makeRoster(),
  }),
]

const ALL_TYPE_IDS = EVENT_TYPES.map((t) => t.id)

interface HarnessArgs {
  events: Event[]
  isAdmin: boolean
  onToggleType: (typeId: string) => void
  onToggleState: (state: AttendanceState) => void
  onToggleShowPast: (showPast: boolean) => void
  onHeroRespond: (state: AttendanceState) => void
  onRespond: (eventId: string, state: AttendanceState) => void
  onRespondFor: (eventId: string, userId: string, state: AttendanceState) => void
  onAttend: (typeId: string) => void
}

function EventsPageHarness(args: HarnessArgs) {
  const [activeTypeIds, setActiveTypeIds] = useState(new Set(ALL_TYPE_IDS))
  const [activeStates, setActiveStates] = useState(new Set(ALL_ATTENDANCE_STATES))
  const [activeTurnouts, setActiveTurnouts] = useState(new Set<TurnoutBucket>(ALL_TURNOUT_BUCKETS))
  const [showPast, setShowPast] = useState(false)
  const [setByOthersOnly, setSetByOthersOnly] = useState(false)
  const [defaultExpanded, setDefaultExpanded] = useState(false)
  const [answers, setAnswers] = useState<Record<string, Record<string, AttendanceState>>>({})
  const answer = (eventId: string, userId: string, state: AttendanceState) =>
    setAnswers((a) => ({ ...a, [eventId]: { ...a[eventId], [userId]: state } }))

  const events = args.events.map((e) => {
    const picked = answers[e.id]
    if (!picked) return e
    return {
      ...e,
      myState: picked['u-me'] ?? e.myState,
      attendances: e.attendances.map((m) => (picked[m.userId] ? { ...m, state: picked[m.userId] } : m)),
    }
  })
  const { heroEvent: hero, listEvents, bulkAttendEvents, resultCount, setByOthersCount, emptyMessage } = eventsPageContent({
    events,
    allTypeIds: ALL_TYPE_IDS,
    activeTypeIds,
    activeStates,
    activeTurnouts,
    showPast,
    setByOthersOnly,
    currentMemberId: 'u-me',
    now: NOW,
    isLoading: false,
    error: undefined,
  })
  const groups = groupByType(bulkAttendEvents)

  return (
    <EventsPageView
      createAction={
        args.isAdmin && (
          // Same markup as CreateEventSheet's trigger: icon-only below sm.
          <Button className="max-sm:size-11 max-sm:px-0">
            <Plus size={16} />
            <span className="sr-only sm:not-sr-only">New Event</span>
          </Button>
        )
      }
      filters={{
        eventTypes: EVENT_TYPES,
        activeTypeIds,
        activeStates,
        activeTurnouts,
        showTurnout: true,
        showPast,
        resultCount,
        setByOthersOnly,
        setByOthersCount,
        onToggleSetByOthers: () => setSetByOthersOnly((on) => !on),
        onToggleType: (id) => {
          args.onToggleType(id)
          setActiveTypeIds((s) => toggleTypeSelection(s, ALL_TYPE_IDS, id))
        },
        onToggleState: (state) => {
          args.onToggleState(state)
          setActiveStates((s) => toggleTypeSelection(s, ALL_ATTENDANCE_STATES, state))
        },
        onToggleTurnout: (bucket) => setActiveTurnouts((s) => toggleTypeSelection(s, ALL_TURNOUT_BUCKETS, bucket)),
        onToggleShowPast: (next) => {
          args.onToggleShowPast(next)
          setShowPast(next)
        },
        onClearFilters: () => {
          setActiveTypeIds(new Set(ALL_TYPE_IDS))
          setActiveStates(new Set(ALL_ATTENDANCE_STATES))
          setActiveTurnouts(new Set(ALL_TURNOUT_BUCKETS))
          setShowPast(false)
          setSetByOthersOnly(false)
        },
      }}
      panelMenu={{ defaultExpanded, onDefaultExpandedChange: setDefaultExpanded }}
      heroEventId={hero?.id}
      hero={
        hero && (
          <NextEventHeroView
            event={hero}
            myState={hero.myState}
            now={NOW}
            defaultRosterOpen={defaultExpanded}
            onRespond={(state) => {
              args.onHeroRespond(state)
              answer(hero.id, 'u-me', state)
            }}
            lineup={
              <EventLineupPanel
                attendances={hero.attendances}
                roster={hero.roster}
                currentUserId="u-me"
                substitutes={hero.substitutes}
                summary={false}
                onCallInSubstitutes={() => {}}
                onSetSubstituteState={() => {}}
                onTakeOffSubstitute={() => {}}
                onRespond={(userId, state) => {
                  args.onRespondFor(hero.id, userId, state)
                  answer(hero.id, userId, state)
                }}
              />
            }
          />
        )
      }
      bulkBar={<BulkAttendBarView groups={groups} onAttend={args.onAttend} />}
      list={{
        events: listEvents,
        now: NOW,
        onRetry: noop,
        currentUserId: 'u-me',
        defaultRosterOpen: defaultExpanded,
        onRespond: (eventId, state) => {
          args.onRespond(eventId, state)
          answer(eventId, 'u-me', state)
        },
        rosterPanel: (event) => (
          <EventLineupPanel
            attendances={event.attendances}
            roster={event.roster}
            currentUserId="u-me"
            substitutes={event.substitutes}
            onCallInSubstitutes={() => {}}
            onSetSubstituteState={() => {}}
            onTakeOffSubstitute={() => {}}
            onRespond={(userId, state) => {
              args.onRespondFor(event.id, userId, state)
              answer(event.id, userId, state)
            }}
          />
        ),
        emptyMessage,
      }}
    />
  )
}

const shell = appShell('events')

const meta = {
  title: 'pages/events/EventsPageView',
  component: EventsPageHarness,
  parameters: shell.parameters,
  args: {
    events: EVENTS,
    isAdmin: true,
    onToggleType: fn(),
    onToggleState: fn(),
    onToggleShowPast: fn(),
    onRespondFor: fn(),
    onHeroRespond: fn(),
    onRespond: fn(),
    onAttend: fn(),
  },
} satisfies Meta<typeof EventsPageHarness>

export default meta

type Story = StoryObj<typeof meta>

/** The hero's own controls, scoped so "Going" cannot resolve to a list card's answer button. */
const hero = (canvas: ReturnType<typeof within>) => within(canvas.getByRole('region', { name: 'Next up' }))

export const Data: Story = {
  decorators: shell.decorators,
  parameters: { chromatic: { modes: { ...pageModes, ...dutchMode } } },
  play: async ({ canvas, globals }) => {
    if (globals.locale === 'nl') {
      await expect(canvas.getByRole('heading', { name: 'Events' })).toBeInTheDocument()
      const dutchHero = within(canvas.getByRole('region', { name: 'Volgende' }))
      await expect(dutchHero.getByRole('button', { name: 'Aanwezig' })).toHaveAttribute('aria-pressed', 'false')
      await expect(dutchHero.getByRole('button', { name: /Toon opstelling/ })).toBeInTheDocument()
      await expect(canvas.getAllByRole('button', { name: /toon opstelling/i })).toHaveLength(4)
      await expect(canvas.getByRole('button', { name: 'Filters' })).toHaveAttribute('aria-expanded', 'false')
      await expect(canvas.getByRole('link', { name: 'Agendalinks' })).toBeInTheDocument()
      await expect(canvas.getByRole('link', { name: 'Profiel' })).toBeInTheDocument()
      await expect(canvas.getByText(/events? (past|passen) bij deze filters/)).toBeInTheDocument()
      return
    }
    await expect(canvas.getByRole('heading', { name: 'Events' })).toBeInTheDocument()
    const listLine = within(canvas.getByRole('heading', { level: 2, name: 'Upcoming' }).parentElement!)
    await expect(listLine.getByRole('button', { name: 'New Event' })).toBeInTheDocument()
    await expect(canvas.getByRole('button', { name: 'Filters' })).toHaveAttribute('aria-expanded', 'false')
    await expect(canvas.getByRole('link', { name: 'Calendar links' })).toHaveAttribute('href', '/t/setpoint-vt/calendar')
    await expect(canvas.getByText('Next up')).toBeInTheDocument()
    await expect(canvas.getAllByText('Training — Court 2')).toHaveLength(1)
    await expect(hero(canvas).getByRole('button', { name: 'Going' })).toHaveAttribute('aria-pressed', 'false')
    await expect(canvas.getAllByRole('button', { name: /show lineup/i })).toHaveLength(4)
    await expect(canvas.queryByText('Lineup')).not.toBeInTheDocument()
    await expect(canvas.getByRole('button', { name: 'Mark me going for 1 training' })).toBeInTheDocument()
    await expect(canvas.queryByRole('button', { name: 'Mark me going for 2 trainings' })).not.toBeInTheDocument()
    await expect(canvas.getByRole('button', { name: 'Mark me going for 1 social' })).toBeInTheDocument()
    for (const title of [
      'League Match vs Smash United',
      'Training — Court 1',
      'Season kick-off drinks',
      'Beach tournament Scheveningen',
    ]) {
      await expect(canvas.getByText(title)).toBeInTheDocument()
    }
    // The sidebar repeats the team chip from `lg`; at this width only the header's is visible.
    await expect(canvas.getAllByText('Setpoint VT').filter((el) => el.checkVisibility())).toHaveLength(1)
    await expect(canvas.getByRole('link', { name: 'Events' })).toHaveAttribute('aria-current', 'page')
  },
}

const noop = () => {}
const STATIC = {
  filters: {
    eventTypes: EVENT_TYPES,
    activeTypeIds: new Set(ALL_TYPE_IDS),
    activeStates: new Set(ALL_ATTENDANCE_STATES),
    activeTurnouts: new Set<TurnoutBucket>(ALL_TURNOUT_BUCKETS),
    showTurnout: true,
    showPast: false,
    resultCount: 0,
    setByOthersOnly: false,
    setByOthersCount: 0,
    onToggleSetByOthers: noop,
    onToggleType: noop,
    onToggleState: noop,
    onToggleTurnout: noop,
    onToggleShowPast: noop,
    onClearFilters: noop,
  },
  panelMenu: { defaultExpanded: false, onDefaultExpandedChange: noop },
}

// Hosted in the app column rather than the real shell (unlike Data/Interactions): one header and
// one tab bar around a Stack of four pages would frame them as a single page. Data already proves
// the real shell renders this View correctly; this story's job is the four prop shapes, not the
// chrome.
export const Shells: Story = {
  decorators: [...appColumn.decorators, withRouter],
  render: () => (
    <Stack
      items={{
        Loading: <EventsPageView {...STATIC} list={{ events: [], isLoading: true, now: NOW, onRetry: noop }} />,
        Error: <EventsPageView {...STATIC} list={{ events: [], error: new Error('boom'), now: NOW, onRetry: noop }} />,
        Empty: <EventsPageView {...STATIC} list={{ events: [], now: NOW, onRetry: noop }} />,
        'Filtered to nothing': (
          <EventsPageView
            {...STATIC}
            filters={{ ...STATIC.filters, activeTypeIds: new Set([SOCIAL.id]) }}
            list={{ events: [], now: NOW, emptyMessage: 'No events of the chosen type. Use Clear filters to see everything.', onRetry: noop }}
          />
        ),
        'Nothing within the week': (
          <EventsPageView
            {...STATIC}
            bulkBar={<BulkAttendBarView groups={groupByType([EVENTS[4]])} onAttend={noop} />}
            list={{ events: [EVENTS[4]], now: NOW, currentUserId: 'u-me', onRetry: noop }}
          />
        ),
      }}
    />
  ),
  play: async ({ canvas }) => {
    const region = (name: string) => within(canvas.getByRole('region', { name }))
    await expect(region('Loading').getByRole('status', { name: /loading events/i })).toBeInTheDocument()
    await expect(region('Error').getByText(/couldn't load events/i)).toBeInTheDocument()
    await expect(region('Empty').getByText('No upcoming events.')).toBeInTheDocument()
    await expect(region('Filtered to nothing').getByText('No events of the chosen type. Use Clear filters to see everything.')).toBeInTheDocument()
    await expect(
      region('Filtered to nothing').getByRole('button', { name: 'Clear filters' }),
    ).toBeInTheDocument()
    await expect(region('Nothing within the week').queryByText('Next up')).not.toBeInTheDocument()
    await expect(region('Nothing within the week').getByText('Beach tournament Scheveningen')).toBeInTheDocument()
    await expect(canvas.queryByText('Next up')).not.toBeInTheDocument()
  },
}

// The cards and the hero change inside a view transition (useViewTransitionValue), so what a filter
// leaves on the page shows after a frame or two: those assertions wait.
const countViewTransitions = () => {
  const started = fn()
  const original = document.startViewTransition.bind(document)
  document.startViewTransition = ((update?: ViewTransitionUpdateCallback) => {
    started(document.body.innerText)
    return original(update)
  }) as typeof document.startViewTransition
  return { started, stop: () => void delete (document as { startViewTransition?: unknown }).startViewTransition }
}

const forceReducedMotion = () => {
  const original = window.matchMedia
  window.matchMedia = ((query: string) => ({
    matches: query.includes('prefers-reduced-motion: reduce'),
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as typeof window.matchMedia
  return () => void (window.matchMedia = original)
}

export const Interactions: Story = {
  decorators: shell.decorators,
  parameters: { chromatic: { disableSnapshot: true } },
  play: async ({ canvas, userEvent, args }) => {
    const transitions = countViewTransitions()
    try {
      await interactions({ canvas, userEvent, args }, transitions.started)
    } finally {
      transitions.stop()
    }
  },
}

async function interactions(
  { canvas, userEvent, args }: Pick<Parameters<NonNullable<Story['play']>>[0], 'canvas' | 'userEvent' | 'args'>,
  transitions: ReturnType<typeof fn>,
) {
    await expect(canvas.getByRole('button', { name: 'Mark me going for 1 training' })).toBeInTheDocument()
    await userEvent.click(hero(canvas).getByRole('button', { name: 'Going' }))
    await expect(args.onHeroRespond).toHaveBeenCalledWith('ATTENDING')
    await expect(hero(canvas).getByRole('button', { name: 'Going' })).toHaveAttribute('aria-pressed', 'true')
    await expect(canvas.getByRole('button', { name: 'Mark me going for 1 training' })).toBeInTheDocument()
    await expect(transitions).not.toHaveBeenCalled()

    await userEvent.click(canvas.getByRole('button', { name: 'Filters' }))
    await userEvent.click(canvas.getByRole('button', { name: 'Match' }))
    await expect(args.onToggleType).toHaveBeenCalledWith(MATCH.id)
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(canvas.queryByText('Training — Court 1')).not.toBeInTheDocument())
    await expect(transitions).toHaveBeenCalledTimes(1)
    await expect(canvas.getAllByText('League Match vs Smash United')).toHaveLength(1)
    await expect(hero(canvas).getByRole('button', { name: "Can't" })).toBeInTheDocument()
    await userEvent.click(canvas.getByRole('button', { name: 'Clear filters' }))
    await expect(await canvas.findByText('Training — Court 1')).toBeInTheDocument()
    await expect(transitions).toHaveBeenCalledTimes(2)

    await expect(canvas.queryByRole('button', { name: /Sofia — Maybe/ })).not.toBeInTheDocument()
    await userEvent.click(canvas.getByRole('button', { name: 'Filters' }))
    await userEvent.click(within(canvas.getByRole('region', { name: 'Filters' })).getByRole('switch', { name: 'Keep panels open' }))
    await userEvent.click(canvas.getByRole('button', { name: 'Filters' }))
    await expect(canvas.getAllByRole('button', { name: /Hide (answer options and )?lineup/ })).toHaveLength(4)
    await expect(within(canvas.getByRole('region', { name: 'Next up' })).getByText('Lineup')).toBeInTheDocument()

    // The hero's lineup comes first in the DOM, so the match card's chip is the second.
    await userEvent.click(canvas.getAllByRole('button', { name: /Sofia — Maybe/ })[1])
    const sheet = within(await within(document.body).findByRole('dialog'))
    await expect(sheet.getByText(/you are answering for them/)).toBeInTheDocument()
    await userEvent.click(sheet.getByRole('button', { name: "Can't" }))
    await expect(args.onRespondFor).toHaveBeenCalledWith('evt-match', 'u-4', 'ABSENT')

    // `Keep panels open` is on, so the first card's panel already shows its answer options.
    const change = canvas.getAllByRole('button', { name: /Hide answer options and lineup/ })[0]
    // The hero offers Maybe too, so the pick is scoped to the panel this trigger controls.
    const options = within(document.getElementById(change.getAttribute('aria-controls')!)!)
    await userEvent.click(options.getByRole('button', { name: 'Maybe' }))
    await expect(args.onRespond).toHaveBeenCalledWith('evt-match', 'MAYBE')

    await userEvent.click(canvas.getByRole('button', { name: 'Mark me going for 1 social' }))
    await expect(args.onAttend).toHaveBeenCalledWith(SOCIAL.id)

    await userEvent.click(canvas.getByRole('button', { name: 'Filters' }))
    await userEvent.click(within(canvas.getByRole('region', { name: 'Filters' })).getByRole('switch', { name: 'Show past events' }))
    await expect(args.onToggleShowPast).toHaveBeenCalledWith(true)
    await expect(canvas.getByRole('heading', { level: 2, name: 'All events' })).toBeInTheDocument()
    await expect(canvas.queryByRole('heading', { name: 'Upcoming' })).not.toBeInTheDocument()
    await waitFor(() => expect(canvas.queryByRole('region', { name: 'Next up' })).not.toBeInTheDocument())
    await expect(transitions).toHaveBeenCalledTimes(3)

    const restoreMotion = forceReducedMotion()
    try {
      await userEvent.click(within(canvas.getByRole('region', { name: 'Filters' })).getByRole('switch', { name: 'Show past events' }))
      await expect(canvas.getByRole('region', { name: 'Next up' })).toBeInTheDocument()
      await expect(transitions).toHaveBeenCalledTimes(3)
    } finally {
      restoreMotion()
    }

    const card = (title: string) => within(canvas.getByText(title).closest<HTMLElement>('[data-event-card]')!)
    const answerGoing = async (title: string) => {
      const trigger = card(title).getByRole('button', { name: /^Respond/ })
      // `Keep panels open` may already hold this card open; a click would close it.
      if (trigger.getAttribute('aria-expanded') !== 'true') await userEvent.click(trigger)
      const controls = trigger.getAttribute('aria-controls')!
      await userEvent.click(within(document.getElementById(controls)!).getByRole('button', { name: 'Going' }))
    }
    const filters = () => within(canvas.getByRole('region', { name: 'Filters' }))
    const transitionsBefore = transitions.mock.calls.length
    await userEvent.click(filters().getByRole('button', { name: 'Not responded' }))
    await waitFor(() => expect(canvas.queryByText('Beach tournament Scheveningen')).not.toBeInTheDocument())
    await expect(transitions).toHaveBeenCalledTimes(transitionsBefore + 1)
    await answerGoing('Training — Court 1')
    await expect(args.onRespond).toHaveBeenCalledWith('evt-training-2', 'ATTENDING')
    await waitFor(() => expect(canvas.queryByText('Training — Court 1')).not.toBeInTheDocument())
    await expect(transitions).toHaveBeenCalledTimes(transitionsBefore + 2)
    await userEvent.click(canvas.getByRole('button', { name: 'Clear filters' }))
    await expect(await canvas.findByText('Beach tournament Scheveningen')).toBeInTheDocument()

    await answerGoing('Season kick-off drinks')
    await expect(card('Season kick-off drinks').getByText("You're in")).toBeInTheDocument()
    const beforeToggle = transitions.mock.calls.length
    await userEvent.click(filters().getByRole('button', { name: 'Social' }))
    await expect(card('Season kick-off drinks').getByText("You're in")).toBeInTheDocument()
    await waitFor(() => expect(canvas.queryByText('Beach tournament Scheveningen')).not.toBeInTheDocument())
    await expect(transitions).toHaveBeenCalledTimes(beforeToggle + 1)
    await expect(transitions.mock.lastCall![0]).toMatch(/Season kick-off drinks[\s\S]{0,300}You're in/)
    await expect(card('Season kick-off drinks').getByText("You're in")).toBeInTheDocument()
}
