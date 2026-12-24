import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, within } from 'storybook/test'
import { withRouter } from '@shared/testing/router-decorator'
import { makeEvent, makeRoster } from '@shared/testing/event-fixtures'
import { Stack } from '@shared/testing/stack'
import { darkMode } from '../../../../.storybook/modes'
import { EventCard } from './EventCard'

const NOW = new Date(2026, 7, 10, 9, 0) // Monday 10 August 2026, 09:00 local
const on = (day: number, hour = 20, minute = 0) => new Date(2026, 7, day, hour, minute).toISOString()

const PANEL = <p>Setter · Sanne, Sofia</p>
const PANEL_TEXT = 'Setter · Sanne, Sofia'

const meta = {
  title: 'entities/event/EventCard',
  component: EventCard,
  decorators: [withRouter],
  args: { now: NOW, myState: 'NOT_RESPONDED', onRespond: fn(), rosterPanel: PANEL },
  parameters: { chromatic: { modes: darkMode } },
} satisfies Meta<typeof EventCard>

export default meta

type Story = StoryObj<typeof meta>

export const Gallery: Story = {
  args: { event: makeEvent() },
  render: (args) => (
    <Stack
      items={{
        Populated: (
          <EventCard {...args} event={makeEvent({ startTime: on(13, 14, 30), location: 'Sportcentrum Noord' })} />
        ),
        Answered: <EventCard {...args} event={makeEvent({ startTime: on(13) })} myState="ATTENDING" />,
        'Set by a teammate': (
          <EventCard {...args} event={makeEvent({ startTime: on(13) })} myState="ABSENT" setBy="Lisa" />
        ),
        'Quiet relative label': <EventCard {...args} event={makeEvent({ startTime: on(13) })} />,
        'Solid relative label': <EventCard {...args} event={makeEvent({ startTime: on(11) })} />,
        'No relative label': <EventCard {...args} event={makeEvent({ startTime: on(31) })} />,
        // Labelled "Social event" rather than "Social" — the card's own type badge reads "Social" too,
        // and the two would collide on the same text query within this region.
        'Social event': (
          <EventCard
            {...args}
            event={makeEvent({
              eventType: { id: 'et-4', name: 'Social', color: '#F4B400' },
              title: 'Season kick-off drinks',
              startTime: on(15, 21, 0),
              location: 'Café De Hoek',
              roster: {
                trackRoster: false,
                totalTarget: undefined,
                totalAttending: 11,
                playingAttending: 11,
                staffAttending: 0,
                substituteAttending: 0,
                positions: [],
                unassignedAttending: 0,
                openSlots: 0,
                state: 'OFF',
              },
            })}
          />
        ),
        'Roster verdict': (
          <EventCard
            {...args}
            defaultRosterOpen
            event={makeEvent({
              startTime: on(13, 14, 30),
              location: 'Sportcentrum Noord',
              roster: makeRoster({
                state: 'CRITICAL',
                openSlots: 2,
                totalAttending: 5,
                positions: [
                  { id: 'pos-setter', label: 'Setter', required: 2, attending: 2, kind: 'PLAYING' },
                  { id: 'pos-libero', label: 'Libero', required: 1, attending: 0, kind: 'PLAYING' },
                  { id: 'pos-middle', label: 'Middle', required: 2, attending: 1, kind: 'PLAYING' },
                ],
              }),
            })}
          />
        ),
        'Staff attending': (
          <EventCard
            {...args}
            defaultRosterOpen
            event={makeEvent({
              title: 'Training',
              startTime: on(13, 20, 0),
              roster: makeRoster({
                state: 'HEADCOUNT_SHORT',
                openSlots: 1,
                totalTarget: 12,
                totalAttending: 12,
                positions: [
                  { id: 'pos-setter', label: 'Setter', required: undefined, attending: 11, kind: 'PLAYING' },
                  { id: 'pos-trainer', label: 'Trainer', required: undefined, attending: 1, kind: 'STAFF' },
                ],
              }),
            })}
          />
        ),
        'With description': (
          <EventCard
            {...args}
            event={makeEvent({
              startTime: on(13),
              description: 'Bring both kits — we warm up in the small hall.',
              references: [{ title: 'Nevobo', url: 'https://api.nevobo.nl/permalink/wedstrijd/2018133' }],
            })}
          />
        ),
        'With location': (
          <EventCard {...args} event={makeEvent({ startTime: on(13), location: 'Sporthal De Boog' })} />
        ),
      }}
    />
  ),
  play: async ({ canvas }) => {
    const region = (name: string) => within(canvas.getByRole('region', { name }))

    await expect(region('Populated').getByText('13')).toBeInTheDocument()
    await expect(region('Populated').getByText('14:30')).toBeInTheDocument()
    await expect(region('Populated').getByText('Match')).toBeInTheDocument()
    await expect(region('Populated').getByText('Respond')).toBeInTheDocument()
    await expect(region('Populated').queryByText(/of 8/)).not.toBeInTheDocument()
    await expect(region('Populated').queryByText(/pending/)).not.toBeInTheDocument()

    await expect(region('Answered').getByText("You're in")).toBeInTheDocument()

    const card = (name: string) =>
      canvas.getByRole('region', { name }).querySelector('[data-event-card]')!
    await expect(card('Set by a teammate')).toHaveAttribute('data-set-by-teammate')
    await expect(card('Answered')).not.toHaveAttribute('data-set-by-teammate')
    await expect(region('Set by a teammate').getByText("Lisa said you're out")).toBeInTheDocument()

    await expect(region('Quiet relative label').getByText('in 3 days')).toBeInTheDocument()

    await expect(region('Solid relative label').getByText('Tomorrow')).toBeInTheDocument()

    await expect(region('No relative label').getByText('31')).toBeInTheDocument()
    await expect(region('No relative label').queryByText(/^in \d+ days$/)).not.toBeInTheDocument()
    await expect(
      region('No relative label').queryByText(/^(Today|Tomorrow|This weekend)$/),
    ).not.toBeInTheDocument()

    await expect(region('Social event').getByText('Social')).toBeInTheDocument()
    await expect(region('Social event').getByText('Season kick-off drinks')).toBeInTheDocument()
    await expect(region('Social event').getByText('11 going')).toBeInTheDocument()
    await expect(region('Social event').getByText('This weekend')).toBeInTheDocument()

    await expect(region('Roster verdict').getByText('Missing a position')).toBeInTheDocument()
    await expect(region('Roster verdict').getByText(PANEL_TEXT)).toBeInTheDocument()

    await expect(region('Staff attending').getByText('1 more needed · 11/12')).toBeInTheDocument()
    await expect(region('Staff attending').getByText(PANEL_TEXT)).toBeInTheDocument()

    await expect(
      region('With description').getByText('Bring both kits — we warm up in the small hall.'),
    ).toBeInTheDocument()
    await expect(region('With description').queryByRole('link', { name: /Nevobo/ })).not.toBeInTheDocument()

    await expect(region('With location').getByText('Sporthal De Boog')).toBeInTheDocument()
    const locationRegion = canvas.getByRole('region', { name: 'With location' })
    await expect(locationRegion.querySelectorAll('a[href*="maps.google.com"]')).toHaveLength(0)
  },
}

// A 44px target can lay out a hair under 44 (43.99994 was measured).
const MIN_TARGET_HEIGHT = 44 - 0.01

const hitAt = (el: HTMLElement, x: number, y: number) => el.ownerDocument.elementFromPoint(x, y)

export const Interactions: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
  args: { event: makeEvent() },
  render: (args) => (
    <Stack
      items={{
        'Social event': (
          <EventCard
            {...args}
            event={makeEvent({
              eventType: { id: 'et-4', name: 'Social', color: '#F4B400' },
              title: 'Season kick-off drinks',
              startTime: on(15, 21, 0),
              location: 'Café De Hoek',
              roster: {
                trackRoster: false,
                totalTarget: undefined,
                totalAttending: 11,
                playingAttending: 11,
                staffAttending: 0,
                substituteAttending: 0,
                positions: [],
                unassignedAttending: 0,
                openSlots: 0,
                state: 'OFF',
              },
            })}
          />
        ),
        'Roster verdict': (
          <EventCard
            {...args}
            event={makeEvent({
              startTime: on(13, 14, 30),
              location: 'Sportcentrum Noord',
              roster: makeRoster({
                state: 'CRITICAL',
                openSlots: 2,
                totalAttending: 5,
                positions: [
                  { id: 'pos-setter', label: 'Setter', required: 2, attending: 2, kind: 'PLAYING' },
                  { id: 'pos-libero', label: 'Libero', required: 1, attending: 0, kind: 'PLAYING' },
                  { id: 'pos-middle', label: 'Middle', required: 2, attending: 1, kind: 'PLAYING' },
                ],
              }),
            })}
          />
        ),
        'Staff attending': (
          <EventCard
            {...args}
            event={makeEvent({
              title: 'Training',
              startTime: on(13, 20, 0),
              roster: makeRoster({
                state: 'HEADCOUNT_SHORT',
                openSlots: 1,
                totalTarget: 12,
                totalAttending: 12,
                positions: [
                  { id: 'pos-setter', label: 'Setter', required: undefined, attending: 11, kind: 'PLAYING' },
                  { id: 'pos-trainer', label: 'Trainer', required: undefined, attending: 1, kind: 'STAFF' },
                ],
              }),
            })}
          />
        ),
        'Answer trigger band': (
          <EventCard {...args} event={makeEvent({ startTime: on(13), location: 'Sportcentrum Noord' })} />
        ),
        'Roster trigger band': (
          <EventCard
            {...args}
            event={makeEvent({
              startTime: on(13),
              roster: makeRoster({
                state: 'CRITICAL',
                openSlots: 2,
                totalAttending: 5,
                positions: [{ id: 'pos-libero', label: 'Libero', required: 2, attending: 0, kind: 'PLAYING' }],
              }),
            })}
          />
        ),
        'Thumb sized': <EventCard {...args} event={makeEvent({ startTime: on(13), roster: makeRoster() })} />,
        'Card body still navigates': (
          <EventCard
            {...args}
            event={makeEvent({ startTime: on(13), title: 'Match vs Nova', location: 'Sportcentrum Noord' })}
          />
        ),
      }}
    />
  ),
  play: async ({ canvas, canvasElement, userEvent, args }) => {
    const region = (name: string) => within(canvas.getByRole('region', { name }))

    await userEvent.click(region('Social event').getByRole('button', { name: /Change your answer/ }))
    await expect(region('Social event').getByRole('button', { name: 'Going' })).toBeInTheDocument()

    await expect(region('Roster verdict').queryByText(PANEL_TEXT)).not.toBeInTheDocument()
    await userEvent.click(region('Roster verdict').getByRole('button', { name: /show lineup/ }))
    await expect(region('Roster verdict').getByText(PANEL_TEXT)).toBeInTheDocument()

    await userEvent.click(region('Staff attending').getByRole('button', { name: /show lineup/ }))
    await expect(region('Staff attending').getByText(PANEL_TEXT)).toBeInTheDocument()

    const answerTrigger = region('Answer trigger band').getByRole('button', { name: /Change your answer/ })
    const answerPillEl = region('Answer trigger band').getByText('Respond')
    // The Stack holds several cards, so the target may sit outside the current scroll position —
    // bring it into view before trusting its on-screen coordinates.
    answerPillEl.scrollIntoView({ block: 'center' })
    const pill = answerPillEl.getBoundingClientRect()
    // 6px above the pill: inside the strip's top spacing, where a high thumb lands.
    const answerHit = hitAt(canvasElement, pill.left + pill.width / 2, pill.top - 6)
    await expect(answerTrigger.contains(answerHit)).toBe(true)
    await expect(answerHit?.closest('a')).toBeNull()
    await userEvent.click(answerHit as HTMLElement)
    await expect(region('Answer trigger band').getByRole('button', { name: /^Going$/ })).toBeInTheDocument()
    await expect(args.onRespond).not.toHaveBeenCalled()

    const rosterTrigger = region('Roster trigger band').getByRole('button', { name: /show lineup/ })
    const badgeEl = region('Roster trigger band').getByText('Missing a position')
    badgeEl.scrollIntoView({ block: 'center' })
    const badge = badgeEl.getBoundingClientRect()
    const rosterHit = hitAt(canvasElement, badge.left + badge.width / 2, badge.top - 6)
    await expect(rosterTrigger.contains(rosterHit)).toBe(true)
    await expect(rosterHit?.closest('a')).toBeNull()
    await userEvent.click(rosterHit as HTMLElement)
    await expect(region('Roster trigger band').getByText(PANEL_TEXT)).toBeInTheDocument()

    const box = region('Thumb sized').getByRole('button', { name: /Change your answer or show lineup/ }).getBoundingClientRect()
    await expect(box.height).toBeGreaterThanOrEqual(MIN_TARGET_HEIGHT)

    const link = region('Card body still navigates').getByRole('link', { name: 'Match vs Nova' })
    link.scrollIntoView({ block: 'center' })
    const title = link.getBoundingClientRect()
    const bodyHit = hitAt(canvasElement, canvasElement.getBoundingClientRect().right - 6, title.top + title.height / 2)
    await expect(bodyHit).toBe(link)
  },
}
