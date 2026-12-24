import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState, type ComponentProps } from 'react'
import { expect, fn, within } from 'storybook/test'
import type { EventTypeItem } from '@shared/api/event-types'
import type { AttendanceState } from '@features/attendance-toggle/ui/AttendanceToggle'
import { makeEventType } from '@shared/testing/event-fixtures'
import { Stack } from '@shared/testing/stack'
import { ALL_ATTENDANCE_STATES } from '@entities/event/lib/attendance-states'
import { KeepPanelsOpenRow } from '@features/event-panel-view/ui/KeepPanelsOpenRow'
import { ALL_TURNOUT_BUCKETS, type TurnoutBucket } from '../model/turnout'
import { EventFiltersView } from './EventFiltersView'

const EVENT_TYPES: EventTypeItem[] = [
  makeEventType({ id: 'et-1', name: 'Training', color: '#249E6C' }),
  makeEventType({ id: 'et-2', name: 'Match', color: '#225C9C' }),
  makeEventType({ id: 'et-3', name: 'Tournament', color: '#7B5EA7' }),
]

const ALL = new Set(EVENT_TYPES.map((t) => t.id))
const ALL_STATES = new Set(ALL_ATTENDANCE_STATES)
const ALL_TURNOUTS = new Set(ALL_TURNOUT_BUCKETS)

function WithSlot(props: ComponentProps<typeof EventFiltersView>) {
  const [slot, setSlot] = useState<HTMLElement | null>(null)
  return (
    <div>
      <div className="flex justify-end">
        <EventFiltersView {...props} inlineSlot={slot} />
      </div>
      <div ref={setSlot} />
    </div>
  )
}

const meta = {
  title: 'features/filter-event-types/EventFiltersView',
  component: EventFiltersView,
  render: (args) => <WithSlot {...args} />,
  args: {
    inlineSlot: null,
    eventTypes: EVENT_TYPES,
    activeTypeIds: ALL,
    activeStates: ALL_STATES,
    activeTurnouts: ALL_TURNOUTS,
    showTurnout: true,
    showPast: false,
    resultCount: 7,
    setByOthersOnly: false,
    setByOthersCount: 0,
    onToggleSetByOthers: fn(),
    onToggleType: fn(),
    onToggleState: fn(),
    onToggleTurnout: fn(),
    onToggleShowPast: fn(),
    onClearFilters: fn(),
  },
} satisfies Meta<typeof EventFiltersView>

export default meta

type Story = StoryObj<typeof meta>

// Picture owned by the page composite (pages/EventsPageView) — behavioural only (ADR-0032 §3).
export const Data: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
  args: { setByOthersCount: 2 },
  play: async ({ canvas }) => {
    // A teammate's answer is marked apart from "a filter is active".
    await expect(canvas.getByTestId('set-by-others-dot')).toBeInTheDocument()
    await expect(canvas.queryByTestId('active-filter-dot')).not.toBeInTheDocument()
    await expect(canvas.getByRole('button', { name: 'Filters' })).toHaveAccessibleDescription(
      'A teammate set one of your answers',
    )
    await expect(canvas.getByRole('button', { name: 'Filters' })).toHaveAttribute(
      'aria-expanded',
      'false',
    )
    await expect(canvas.queryByRole('region', { name: 'Filters' })).not.toBeInTheDocument()
    await expect(canvas.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument()
  },
}

export const Shells: Story = {
  render: (args) => (
    <Stack
      items={{
        'Clear filters visible': (
          <WithSlot {...args} activeTypeIds={new Set(['et-2'])} resultCount={2} />
        ),
        // The result count is announced, not shown — a chip tap gives no other sign that the list
        // below moved. Rendered here closed: the sr-only region sits outside the section, so it
        // needs no interaction to read.
        'Announces result count': <WithSlot {...args} resultCount={1} />,
        'Without event types': <WithSlot {...args} eventTypes={[]} activeTypeIds={new Set<string>()} />,
        'Without turnout': <WithSlot {...args} showTurnout={false} />,
        'Set by others on, none left': <WithSlot {...args} setByOthersOnly />,
        // Opened by the play below: the page composite only ever shows the section closed.
        Open: (
          <WithSlot
            {...args}
            viewRow={<KeepPanelsOpenRow defaultExpanded={false} onDefaultExpandedChange={() => {}} />}
          />
        ),
      }}
    />
  ),
  play: async ({ canvas, userEvent }) => {
    const region = (name: string) => within(canvas.getByRole('region', { name }))

    await expect(
      region('Clear filters visible').getByRole('button', { name: 'Clear filters' }),
    ).toBeInTheDocument()
    await expect(region('Clear filters visible').getByTestId('active-filter-dot')).toBeInTheDocument()

    await expect(
      region('Announces result count').getByText('1 event matches these filters'),
    ).toBeInTheDocument()

    await expect(region('Without event types').queryByRole('region', { name: 'Filters' })).not.toBeInTheDocument()
    await expect(region('Without turnout').queryByRole('region', { name: 'Filters' })).not.toBeInTheDocument()

    await userEvent.click(region('Open').getByRole('button', { name: 'Filters' }))
    const open = within(region('Open').getByRole('region', { name: 'Filters' }))
    await expect(open.getByRole('button', { name: 'Training' })).toBeInTheDocument()
    await expect(open.getByRole('group', { name: 'Your answer' })).toBeInTheDocument()
    await expect(open.getByRole('group', { name: 'Turnout' })).toBeInTheDocument()
    await expect(open.getByRole('switch', { name: 'Show past events' })).toHaveAttribute(
      'aria-checked',
      'false',
    )
    await expect(open.getByText('Off — upcoming only')).toBeInTheDocument()
    const switches = open.getAllByRole('switch')
    await expect(switches[switches.length - 1]).toHaveAccessibleName('Keep panels open')
    const allChips = ['Going', 'Maybe', "Can't", 'Not responded',
      'Missing a position', 'Spots open', 'Covered', 'No target set']
    for (const label of allChips) {
      await expect(open.getByRole('button', { name: label })).toHaveAttribute('aria-pressed', 'true')
    }
    await expect(region('Open').queryByTestId('active-filter-dot')).not.toBeInTheDocument()
    await expect(open.queryByRole('button', { name: /Set by someone else/ })).not.toBeInTheDocument()
    await expect(region('Open').queryByTestId('set-by-others-dot')).not.toBeInTheDocument()

    const none = region('Set by others on, none left')
    await expect(none.getByTestId('active-filter-dot')).toBeInTheDocument()
    await expect(none.queryByTestId('set-by-others-dot')).not.toBeInTheDocument()
    await userEvent.click(none.getByRole('button', { name: 'Filters' }))
    await expect(none.getByRole('button', { name: 'Set by someone else (0)' })).toHaveAttribute('aria-pressed', 'true')
  },
}

// Picture owned by Data and Shells — behavioural only (ADR-0032 §1). Several instances because some
// steps need a state the default one is never in (no event types, no Turnout group, a narrowed
// selection already in effect). Each cycle below opens, acts, asserts, then closes (Escape) before
// the next opens, so a query never meets two open sections.
export const Interactions: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
  render: (args) => (
    <Stack
      items={{
        Default: <WithSlot {...args} />,
        'Filtered to one type': <WithSlot {...args} activeTypeIds={new Set(['et-2'])} />,
        'Show past already on': <WithSlot {...args} showPast />,
        'Without event types': (
          <WithSlot {...args} eventTypes={[]} activeTypeIds={new Set<string>()} />
        ),
        'Filtered to not responded': (
          <WithSlot
            {...args}
            activeStates={new Set<AttendanceState>(['NOT_RESPONDED'])}
            resultCount={3}
          />
        ),
        'Filtered to missing a position': (
          <WithSlot
            {...args}
            activeTurnouts={new Set<TurnoutBucket>(['missing-position'])}
            resultCount={2}
          />
        ),
        'Without turnout': <WithSlot {...args} showTurnout={false} />,
        'Clear filters': <WithSlot {...args} activeTypeIds={new Set(['et-2'])} resultCount={2} />,
        'Clear filters, show past alone': <WithSlot {...args} showPast />,
        'Set by others': <WithSlot {...args} setByOthersCount={2} />,
        'Set by others on': <WithSlot {...args} setByOthersCount={2} setByOthersOnly />,
      }}
    />
  ),
  play: async ({ canvas, userEvent, args }) => {
    const region = (name: string) => within(canvas.getByRole('region', { name }))
    const openFilters = async (name: string) =>
      userEvent.click(region(name).getByRole('button', { name: 'Filters' }))
    const closeFilters = () => userEvent.keyboard('{Escape}')

    await openFilters('Default')
    await userEvent.click(region('Default').getByRole('button', { name: 'Match' }))
    await expect(args.onToggleType).toHaveBeenCalledWith('et-2')
    await userEvent.click(region('Default').getByRole('switch', { name: 'Show past events' }))
    await expect(args.onToggleShowPast).toHaveBeenCalledWith(true)
    await userEvent.click(region('Default').getByRole('button', { name: 'Not responded' }))
    await expect(args.onToggleState).toHaveBeenCalledWith('NOT_RESPONDED')
    await userEvent.click(region('Default').getByRole('button', { name: 'Spots open' }))
    await expect(args.onToggleTurnout).toHaveBeenCalledWith('spots-open')
    // The section closes on a second tap of the trigger and on Escape — the Escape handler is on
    // the document, so it works wherever focus is.
    const trigger = region('Default').getByRole('button', { name: 'Filters' })
    await expect(region('Default').getByRole('region', { name: 'Filters' })).toBeInTheDocument()
    await userEvent.click(trigger)
    await expect(trigger).toHaveAttribute('aria-expanded', 'false')
    await expect(region('Default').queryByRole('region', { name: 'Filters' })).not.toBeInTheDocument()
    await openFilters('Default')
    await closeFilters()
    await expect(region('Default').queryByRole('region', { name: 'Filters' })).not.toBeInTheDocument()

    await openFilters('Filtered to one type')
    await expect(
      region('Filtered to one type').getByRole('button', { name: 'Match' }),
    ).toHaveAttribute('aria-pressed', 'true')
    await expect(
      region('Filtered to one type').getByRole('button', { name: 'Training' }),
    ).toHaveAttribute('aria-pressed', 'false')
    await closeFilters()

    await openFilters('Show past already on')
    await expect(
      region('Show past already on').getByRole('switch', { name: 'Show past events' }),
    ).toHaveAttribute('aria-checked', 'true')
    await expect(
      region('Show past already on').getByText('On — past events included'),
    ).toBeInTheDocument()
    await userEvent.click(region('Show past already on').getByRole('switch', { name: 'Show past events' }))
    await expect(args.onToggleShowPast).toHaveBeenLastCalledWith(false)
    await closeFilters()

    await openFilters('Without event types')
    await expect(region('Without event types').queryByText('Event types')).not.toBeInTheDocument()
    await userEvent.click(
      region('Without event types').getByRole('switch', { name: 'Show past events' }),
    )
    await expect(args.onToggleShowPast).toHaveBeenLastCalledWith(true)
    await closeFilters()

    await expect(
      region('Filtered to not responded').getByTestId('active-filter-dot'),
    ).toBeInTheDocument()
    await openFilters('Filtered to not responded')
    await expect(
      region('Filtered to not responded').getByRole('button', { name: 'Not responded' }),
    ).toHaveAttribute('aria-pressed', 'true')
    await expect(
      region('Filtered to not responded').getByRole('button', { name: 'Going' }),
    ).toHaveAttribute('aria-pressed', 'false')
    await expect(
      region('Filtered to not responded').getByRole('button', { name: 'Training' }),
    ).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(region('Filtered to not responded').getByRole('button', { name: 'Maybe' }))
    await expect(args.onToggleState).toHaveBeenLastCalledWith('MAYBE')
    await closeFilters()

    await expect(
      region('Filtered to missing a position').getByTestId('active-filter-dot'),
    ).toBeInTheDocument()
    await openFilters('Filtered to missing a position')
    await expect(
      region('Filtered to missing a position').getByRole('button', { name: 'Missing a position' }),
    ).toHaveAttribute('aria-pressed', 'true')
    for (const label of ['Spots open', 'Covered', 'No target set']) {
      await expect(
        region('Filtered to missing a position').getByRole('button', { name: label }),
      ).toHaveAttribute('aria-pressed', 'false')
    }
    await expect(
      region('Filtered to missing a position').getByRole('button', { name: 'Going' }),
    ).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(
      region('Filtered to missing a position').getByRole('button', { name: 'Spots open' }),
    )
    await expect(args.onToggleTurnout).toHaveBeenLastCalledWith('spots-open')
    await closeFilters()

    await openFilters('Without turnout')
    await expect(region('Without turnout').queryByRole('group', { name: 'Turnout' })).not.toBeInTheDocument()
    await expect(
      region('Without turnout').queryByRole('button', { name: 'Spots open' }),
    ).not.toBeInTheDocument()
    await expect(region('Without turnout').getByRole('group', { name: 'Your answer' })).toBeInTheDocument()
    await expect(
      region('Without turnout').getByRole('switch', { name: 'Show past events' }),
    ).toBeInTheDocument()
    await closeFilters()

    await userEvent.click(region('Clear filters').getByRole('button', { name: 'Clear filters' }))
    await expect(args.onClearFilters).toHaveBeenCalled()
    await userEvent.click(
      region('Clear filters, show past alone').getByRole('button', { name: 'Clear filters' }),
    )
    await expect(args.onClearFilters).toHaveBeenCalledTimes(2)

    await openFilters('Set by others')
    const answers = within(region('Set by others').getByRole('group', { name: 'Your answer' }))
    const chip = answers.getByRole('button', { name: 'Set by someone else (2)' })
    await expect(chip).toHaveAttribute('aria-pressed', 'false')
    await userEvent.click(chip)
    await expect(args.onToggleSetByOthers).toHaveBeenCalledOnce()
    await closeFilters()

    await openFilters('Set by others on')
    await expect(
      region('Set by others on').getByRole('button', { name: 'Set by someone else (2)' }),
    ).toHaveAttribute('aria-pressed', 'true')
    await expect(region('Set by others on').getByTestId('active-filter-dot')).toBeInTheDocument()
    await userEvent.click(region('Set by others on').getByRole('button', { name: 'Clear filters' }))
    await expect(args.onClearFilters).toHaveBeenCalledTimes(3)
  },
}
