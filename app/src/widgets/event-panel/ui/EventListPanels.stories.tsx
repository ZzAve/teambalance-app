import { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, within } from 'storybook/test'
import type { AttendanceEntry, Event } from '@shared/api/events'
import { withRouter } from '@shared/testing/router-decorator'
import { makeAttendee, makeEvent, makeRoster, NO_ROSTER } from '@shared/testing/event-fixtures'
import { EventListView } from '@entities/event/ui/EventListView'
import { KeepPanelsOpenRow } from '@features/event-panel-view/ui/KeepPanelsOpenRow'
import { Stack } from '@shared/testing/stack'
import { EventLineupPanel } from './EventLineupPanel'

/**
 * It lives in `widgets/` rather than beside `EventListView` because the panel is a widget and the
 * list is an entity: a story file in `entities/` may not import one (eslint-plugin-boundaries).
 */
const [SANNE, SOFIA, LARS, MILAN, MEES, TESS, BRAM, UWE] = [
  ['u-1', 'Sanne Bakker', 'Setter'],
  ['u-2', 'Sofia de Wit', 'Setter'],
  ['u-3', 'Lars Peters', 'Libero'],
  ['u-4', 'Milan Visser', 'Middle'],
  ['u-5', 'Mees Jansen', 'Middle'],
  ['u-6', 'Tess de Groot', 'Outside'],
  ['u-7', 'Bram Willems', 'Outside'],
  ['u-8', 'Uwe Hofman', 'Unassigned'],
] as const

type Answer = AttendanceEntry['state']

const team = (answers: [readonly [string, string, string], Answer][]): AttendanceEntry[] =>
  answers.map(([[id, name, role], state]) => makeAttendee(id, name, role, { state }))

const pos = (label: string, required: number | undefined, attending: number) => ({
  id: `p-${label.toLowerCase()}`,
  label,
  required,
  attending,
  kind: 'PLAYING' as const,
})

const TYPES = {
  match: { id: 'et-match', name: 'Match', color: '#3b82f6' },
  training: { id: 'et-training', name: 'Training', color: '#249E6C' },
  social: { id: 'et-social', name: 'Social', color: '#E0A526' },
}

const NOW = new Date(2026, 7, 10, 9, 0)
const on = (day: number, hour = 20) => new Date(2026, 7, day, hour, 0).toISOString()

const MISSING_A_POSITION = makeEvent({
  id: 'evt-critical',
  eventType: TYPES.match,
  title: 'League Match vs Smash United',
  startTime: on(11, 14),
  location: 'Sportcentrum Noord',
  myState: 'NOT_RESPONDED',
  roster: makeRoster({
    state: 'CRITICAL',
    totalAttending: 4,
    positions: [pos('Setter', 2, 2), pos('Libero', 1, 1), pos('Middle', 2, 0), pos('Outside', 2, 1)],
  }),
  attendances: team([
    [SANNE, 'ATTENDING'], [SOFIA, 'ATTENDING'], [LARS, 'ATTENDING'], [MILAN, 'ABSENT'],
    [MEES, 'NOT_RESPONDED'], [TESS, 'ATTENDING'], [BRAM, 'MAYBE'], [UWE, 'NOT_RESPONDED'],
  ]),
})

const SPOTS_OPEN = makeEvent({
  id: 'evt-spots',
  eventType: TYPES.training,
  title: 'Tuesday Training',
  startTime: on(13),
  location: 'Sporthal De Toekomst',
  myState: 'ATTENDING',
  roster: makeRoster({
    state: 'SPOTS_OPEN',
    totalAttending: 5,
    positions: [pos('Setter', 2, 1), pos('Libero', 1, 1), pos('Middle', 2, 2), pos('Outside', 2, 1)],
  }),
  attendances: team([
    [SANNE, 'ATTENDING'], [SOFIA, 'MAYBE'], [LARS, 'ATTENDING'], [MILAN, 'ATTENDING'],
    [MEES, 'ATTENDING'], [TESS, 'ATTENDING'], [BRAM, 'ABSENT'], [UWE, 'NOT_RESPONDED'],
  ]),
})

const LINEUP_SET = makeEvent({
  id: 'evt-set',
  eventType: TYPES.training,
  title: 'Friday Training',
  startTime: on(14),
  location: 'Sporthal De Toekomst',
  myState: 'ATTENDING',
  roster: makeRoster({
    state: 'LINEUP_SET',
    totalAttending: 7,
    positions: [pos('Setter', 2, 2), pos('Libero', 1, 1), pos('Middle', 2, 2), pos('Outside', 2, 2)],
  }),
  attendances: team([
    [SANNE, 'ATTENDING'], [SOFIA, 'ATTENDING'], [LARS, 'ATTENDING'], [MILAN, 'ATTENDING'],
    [MEES, 'ATTENDING'], [TESS, 'ATTENDING'], [BRAM, 'ATTENDING'], [UWE, 'NOT_RESPONDED'],
  ]),
})

const HEADCOUNT_SHORT = makeEvent({
  id: 'evt-headcount',
  eventType: TYPES.match,
  title: 'Regio-toernooi',
  startTime: on(20, 10),
  location: 'Topsportcentrum',
  myState: 'MAYBE',
  roster: makeRoster({
    state: 'HEADCOUNT_SHORT',
    totalTarget: 8,
    totalAttending: 5,
    openSlots: 3,
    positions: [],
    unassignedAttending: 5,
  }),
  attendances: team([
    [SANNE, 'ATTENDING'], [SOFIA, 'ATTENDING'], [LARS, 'ATTENDING'], [MILAN, 'ATTENDING'],
    [MEES, 'ATTENDING'], [TESS, 'MAYBE'], [BRAM, 'ABSENT'], [UWE, 'NOT_RESPONDED'],
  ]),
})

const SOCIAL = makeEvent({
  id: 'evt-social',
  eventType: TYPES.social,
  title: 'Season Drinks',
  startTime: on(22, 21),
  location: 'Café De Zwaluw',
  myState: 'MAYBE',
  roster: makeRoster({ ...NO_ROSTER, totalAttending: 4 }),
  attendances: team([
    [SANNE, 'ATTENDING'], [SOFIA, 'MAYBE'], [LARS, 'ATTENDING'], [MILAN, 'ATTENDING'],
    [MEES, 'ATTENDING'], [TESS, 'MAYBE'], [BRAM, 'ABSENT'], [UWE, 'NOT_RESPONDED'],
  ]),
})

const EVERY_ROSTER_STATE = [MISSING_A_POSITION, SPOTS_OPEN, LINEUP_SET, HEADCOUNT_SHORT, SOCIAL]

/**
 * An open card's disclosure. Matched unanchored and by both wordings on purpose: the accessible name
 * is the answer and the readiness badge *plus* the sr-only verb ("Respond Missing a position Hide
 * answer options and lineup"), so it never starts with `Hide`, and a social says `who's coming`
 * where a tracked event says `lineup`.
 */
const OPEN_PANEL = /Hide answer options and (lineup|who's coming)/

interface ListWithPanelsProps {
  events: Event[]
  defaultExpanded?: boolean
  onDefaultExpandedChange?: (defaultExpanded: boolean) => void
  onRespond?: (eventId: string, userId: string, state: Event['myState']) => void
}

function ListWithPanels({
  events,
  defaultExpanded: initialExpanded = false,
  onDefaultExpandedChange,
  onRespond,
}: ListWithPanelsProps) {
  const [defaultExpanded, setDefaultExpanded] = useState(initialExpanded)

  return (
    <div>
      <div className="mb-2">
        <KeepPanelsOpenRow
          defaultExpanded={defaultExpanded}
          onDefaultExpandedChange={(next) => {
            onDefaultExpandedChange?.(next)
            setDefaultExpanded(next)
          }}
        />
      </div>
      <EventListView
        events={events}
        now={NOW}
        onRetry={() => {}}
        currentUserId={LARS[0]}
        defaultRosterOpen={defaultExpanded}
        rosterPanel={(event) => (
          <EventLineupPanel
            attendances={event.attendances}
            roster={event.roster}
            currentUserId={LARS[0]}
            substitutes={event.substitutes}
            onCallInSubstitutes={() => {}}
            onSetSubstituteState={() => {}}
            onTakeOffSubstitute={() => {}}
            onRespond={(userId, state) => onRespond?.(event.id, userId, state)}
          />
        )}
      />
    </div>
  )
}

const meta = {
  title: 'widgets/event-panel/EventListPanels',
  component: ListWithPanels,
  decorators: [withRouter],
  args: { events: EVERY_ROSTER_STATE },
} satisfies Meta<typeof ListWithPanels>

export default meta

type Story = StoryObj<typeof meta>

// Picture owned by the page composite (pages/EventsPageView) — behavioural only (ADR-0032 §3).
export const Data: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
  play: async ({ canvas }) => {
    await expect(canvas.getByText('Missing a position')).toBeInTheDocument()
    await expect(canvas.getByText('2 spots open')).toBeInTheDocument()
    await expect(canvas.getByText('Lineup set')).toBeInTheDocument()
    await expect(canvas.getByText('3 more needed · 5/8')).toBeInTheDocument()
    await expect(canvas.getByText('4 going')).toBeInTheDocument()
    await expect(canvas.queryByText('Sanne Bakker')).not.toBeInTheDocument()
    await expect(canvas.queryByText('Lineup')).not.toBeInTheDocument()
  },
}

// Zero-padded, because the panel sorts members by name and "Member 10" sorts before "Member 2" —
// which would make the assertions below read backwards for a reason that has nothing to do with the
// cap they are about.
const BIG_SQUAD = Array.from({ length: 17 }, (_, i) =>
  makeAttendee(`u-big-${i}`, `Member ${String(i + 1).padStart(2, '0')}`, 'Unassigned', {
    state: i % 4 === 0 ? 'NOT_RESPONDED' : 'ATTENDING',
  }),
)

const bigSquadEvents = (): Event[] => [
  makeEvent({
    id: 'evt-big',
    eventType: TYPES.training,
    title: 'Club Night',
    startTime: on(12),
    roster: makeRoster({ state: 'TALLY_ONLY', openSlots: 0, totalAttending: 13, positions: [] }),
    attendances: BIG_SQUAD,
  }),
  SOCIAL,
]

export const Shells: Story = {
  render: (args) => (
    <Stack
      items={{
        'Every panel open': <ListWithPanels {...args} defaultExpanded />,
        'A big squad is capped': <ListWithPanels {...args} defaultExpanded events={bigSquadEvents()} />,
      }}
    />
  ),
  play: async ({ canvas }) => {
    const region = (name: string) => within(canvas.getByRole('region', { name }))
    const everyPanelOpen = region('Every panel open')

    await expect(everyPanelOpen.getAllByRole('button', { name: OPEN_PANEL })).toHaveLength(5)
    await expect(everyPanelOpen.getAllByRole('switch', { name: 'Keep panels open' })).toHaveLength(1)

    await expect(everyPanelOpen.getAllByText(/^0 of \d+, nobody yet$/).length).toBeGreaterThan(0)
    await expect(everyPanelOpen.getAllByText(/Sanne/)).toHaveLength(5)
    await expect(everyPanelOpen.getAllByRole('button', { name: /Uwe Hofman — Not responded/ })).toHaveLength(5)

    const bigSquad = region('A big squad is capped')
    const card = within(bigSquad.getByText('Club Night').closest('[data-event-card]') as HTMLElement)
    await expect(card.getByRole('button', { name: /Member 02 —/ })).toBeInTheDocument()
    await expect(card.queryByRole('button', { name: /Member 16 —/ })).not.toBeInTheDocument()
    await expect(bigSquad.getByRole('button', { name: /Sanne Bakker/ })).toBeInTheDocument()
  },
}

// Fresh per story-run spies (ADR-0032 §1 — a Stack instance a play clicks needs its own): sharing
// the meta-level `args` would mean the "Keep open" instance's clicks show up in the same spy as the
// "Answer from a card" instance's.
const onRespondSpy = fn()
const onDefaultExpandedChangeSpy = fn()

export const Interactions: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
  render: (args) => (
    <Stack
      items={{
        'Answer from a card': <ListWithPanels {...args} defaultExpanded onRespond={onRespondSpy} />,
        'Keep open': <ListWithPanels {...args} onDefaultExpandedChange={onDefaultExpandedChangeSpy} />,
        'Big squad': <ListWithPanels {...args} defaultExpanded events={bigSquadEvents()} />,
      }}
    />
  ),
  play: async ({ canvas, userEvent }) => {
    const region = (name: string) => within(canvas.getByRole('region', { name }))

    const answerFrom = region('Answer from a card')
    const criticalCard = within(
      answerFrom.getByText('League Match vs Smash United').closest('[data-event-card]') as HTMLElement,
    )
    await userEvent.click(criticalCard.getAllByRole('button', { name: /Sanne Bakker/ })[0])
    await userEvent.click(within(document.body).getByRole('button', { name: "Can't" }))
    await expect(onRespondSpy).toHaveBeenCalledWith('evt-critical', SANNE[0], 'ABSENT')

    const keepOpen = region('Keep open')
    const openPanels = () => keepOpen.queryAllByRole('button', { name: OPEN_PANEL })

    await userEvent.click(keepOpen.getAllByRole('button', { name: /show lineup/ })[0])
    await expect(openPanels()).toHaveLength(1)

    await userEvent.click(keepOpen.getByRole('switch', { name: 'Keep panels open' }))
    await expect(onDefaultExpandedChangeSpy).toHaveBeenCalledWith(true)
    await expect(openPanels()).toHaveLength(5)

    await userEvent.click(keepOpen.getByRole('switch', { name: 'Keep panels open' }))
    await expect(onDefaultExpandedChangeSpy).toHaveBeenLastCalledWith(false)
    await expect(openPanels()).toHaveLength(0)

    const bigSquad = region('Big squad')
    const clubNight = within(bigSquad.getByText('Club Night').closest('[data-event-card]') as HTMLElement)
    await userEvent.click(clubNight.getByRole('button', { name: /^Show \d+ more in / }))
    await expect(clubNight.getByRole('button', { name: /Member 16 —/ })).toBeInTheDocument()
    await expect(clubNight.getByRole('button', { name: /Member 17 — Not responded/ })).toBeInTheDocument()
    await expect(bigSquad.getByRole('button', { name: /Sanne Bakker/ })).toBeInTheDocument()
  },
}
