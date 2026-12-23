import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, within } from 'storybook/test'
import type { Event } from '@shared/api/events'
import { withRouter } from '@shared/testing/router-decorator'
import { makeAttendee, makeEvent, makeRoster, NO_ROSTER } from '@shared/testing/event-fixtures'
import { Stack } from '@shared/testing/stack'
import { EventLineupPanel } from '@widgets/event-panel/ui/EventLineupPanel'
import { NextEventHeroView } from './NextEventHeroView'

// There is deliberately no "nothing coming up" story: when no event qualifies the page renders no
// hero at all. That boundary is proven by the selectHeroEvent unit test and the list's Empty story.
const NOW = new Date(2026, 7, 10, 9, 0)

const EVENT = makeEvent({
  id: 'evt-hero',
  eventType: { id: 'et-2', name: 'Training', color: '#249E6C' },
  title: 'Training — Court 2',
  startTime: new Date(2026, 7, 12, 20, 0).toISOString(),
  location: 'Sporthal De Toekomst',
  description: 'Bring both shirts — we split into two sides for the last half hour.',
  attendanceSummary: { attending: 10, maybe: 1, absent: 0, notResponded: 4, roleBreakdown: [] },
  attendances: [
    makeAttendee('u-me', 'Julius', 'Setter', { state: 'NOT_RESPONDED' }),
    makeAttendee('u-2', 'Sanne', 'Setter'),
    makeAttendee('u-3', 'Lars', 'Libero'),
  ],
})

// The same panel the list cards open, behind the same disclosure (#386), without its header
// summary: the hero's badge already states the verdict. Its answer wiring is the container's, so the
// stories prove only that it renders and that its chips stay above the card link's overlay.
const lineupFor = (event: Event) => (
  <EventLineupPanel
    attendances={event.attendances}
    roster={event.roster}
    currentUserId="u-me"
    summary={false}
    onRespond={fn()}
    onCallInSubstitutes={fn()}
    onSetSubstituteState={fn()}
    onTakeOffSubstitute={fn()}
  />
)
const LINEUP = lineupFor(EVENT)

const READY_EVENT = makeEvent({
  ...EVENT,
  roster: makeRoster({
    state: 'LINEUP_SET',
    positions: [
      { id: 'pos-setter', label: 'Setter', required: 2, attending: 2, kind: 'PLAYING' },
      { id: 'pos-libero', label: 'Libero', required: 1, attending: 1, kind: 'PLAYING' },
      { id: 'pos-middle', label: 'Middle', required: 2, attending: 2, kind: 'PLAYING' },
    ],
    totalAttending: 10,
  }),
})

const meta = {
  title: 'widgets/next-event-hero/NextEventHeroView',
  component: NextEventHeroView,
  decorators: [withRouter],
  args: { event: EVENT, now: NOW, myState: 'NOT_RESPONDED', onRespond: fn() },
} satisfies Meta<typeof NextEventHeroView>

/**
 * What is actually on top at the centre of `el` — a real hit-test, not a DOM-tree lookup.
 *
 * These stories run in headless Chromium (Vitest browser mode), so `elementFromPoint` resolves the
 * stretched-link overlay, `z-index` and `pointer-events` exactly as a thumb would. That is the only
 * honest way to prove "this area is clickable": the overlay is a pseudo-element, so it is invisible
 * to queries and to `userEvent`'s own targeting.
 */
function topmostAtCentreOf(el: Element): Element | null {
  const { left, top, width, height } = el.getBoundingClientRect()
  return document.elementFromPoint(left + width / 2, top + height / 2)
}

export default meta

type Story = StoryObj<typeof meta>

// Picture owned by the page composite (pages/EventsPageView) — behavioural only (ADR-0032 §3).
export const Data: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
  args: { lineup: LINEUP },
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByText('Next up')).toBeInTheDocument()
    await expect(canvas.getByText('Training')).toBeInTheDocument()
    await expect(canvas.getByText('Training — Court 2')).toBeInTheDocument()
    await expect(canvas.getByText('Sporthal De Toekomst')).toBeInTheDocument()
    await expect(canvas.getByText(/Bring both shirts/)).toBeInTheDocument()
    // The lineup sits behind the cards' disclosure (#386), closed unless the member keeps panels
    // open: the hero must leave room for the next card on a phone.
    const disclosure = canvas.getByRole('button', { name: /Show who's coming/ })
    await expect(disclosure).toHaveAttribute('aria-expanded', 'false')
    await expect(canvas.queryByText('Lineup')).not.toBeInTheDocument()
    await expect(canvas.queryByRole('button', { name: /^Sanne/ })).not.toBeInTheDocument()
    await userEvent.click(disclosure)
    await expect(canvas.getByRole('button', { name: /Hide who's coming/ })).toHaveAttribute('aria-expanded', 'true')
    await expect(canvas.getByText('Lineup')).toBeInTheDocument()
    await expect(canvas.getByRole('button', { name: /^Sanne/ })).toBeInTheDocument()
    await expect(canvas.queryByText(/^\d+ going$/)).not.toBeInTheDocument()
    await userEvent.click(canvas.getByRole('button', { name: /Hide who's coming/ }))
    await expect(canvas.queryByText('Lineup')).not.toBeInTheDocument()
    await expect(canvas.getByText('2d')).toBeInTheDocument()
    await expect(canvas.getByText(/10 going · you haven't responded/)).toBeInTheDocument()
    // Unanswered: three equal options, none drawn solid like a given answer (ADR-0041 amendment).
    for (const name of ['Going', 'Maybe', "Can't"]) {
      const button = canvas.getByRole('button', { name })
      await expect(button).toHaveAttribute('aria-pressed', 'false')
      await expect(getComputedStyle(button).backgroundColor).not.toBe('rgb(255, 255, 255)')
    }
  },
}

export const Shells: Story = {
  render: (args) => (
    <Stack
      items={{
        Going: <NextEventHeroView {...args} myState="ATTENDING" />,
        'Set by a teammate': <NextEventHeroView {...args} myState="ABSENT" setByTeammate />,
        'Not going': <NextEventHeroView {...args} myState="ABSENT" />,
        Maybe: <NextEventHeroView {...args} myState="MAYBE" />,
        Saving: <NextEventHeroView {...args} isSaving />,
        'Starting today': (
          <NextEventHeroView
            {...args}
            event={makeEvent({ ...EVENT, startTime: new Date(2026, 7, 10, 20, 0).toISOString() })}
          />
        ),
        'Type colour': (
          <NextEventHeroView
            {...args}
            event={makeEvent({ ...EVENT, eventType: { ...EVENT.eventType, name: 'Match', color: '#225C9C' } })}
          />
        ),
        'Light type colour': (
          <NextEventHeroView
            {...args}
            event={makeEvent({ ...EVENT, eventType: { ...EVENT.eventType, name: 'Social', color: '#F4B400' } })}
            myState="MAYBE"
          />
        ),
        'Type without colour': (
          <NextEventHeroView
            {...args}
            event={makeEvent({ ...EVENT, eventType: { ...EVENT.eventType, color: undefined } })}
          />
        ),
        'Readiness covered': (
          <NextEventHeroView
            {...args}
            event={READY_EVENT}
            myState="ATTENDING"
            lineup={lineupFor(READY_EVENT)}
            defaultRosterOpen
          />
        ),
        'Readiness short': (
          <NextEventHeroView
            {...args}
            event={makeEvent({ ...EVENT, roster: makeRoster({ totalAttending: 10 }) })}
            myState="ATTENDING"
          />
        ),
        'Readiness critical': (
          <NextEventHeroView
            {...args}
            event={makeEvent({
              ...EVENT,
              attendanceSummary: { attending: 0, maybe: 0, absent: 2, notResponded: 13, roleBreakdown: [] },
              roster: makeRoster({
                state: 'CRITICAL',
                positions: [
                  { id: 'pos-setter', label: 'Setter', required: 2, attending: 0, kind: 'PLAYING' },
                  { id: 'pos-libero', label: 'Libero', required: 1, attending: 0, kind: 'PLAYING' },
                ],
                totalAttending: 0,
              }),
            })}
          />
        ),
        'Readiness tally only': (
          <NextEventHeroView
            {...args}
            event={makeEvent({ ...EVENT, roster: makeRoster({ state: 'TALLY_ONLY', positions: [], totalAttending: 10, openSlots: 0 }) })}
            myState="ATTENDING"
          />
        ),
        'Readiness not tracked': (
          <NextEventHeroView {...args} event={makeEvent({ ...EVENT, roster: NO_ROSTER })} myState="ATTENDING" />
        ),
        'Lineup open': <NextEventHeroView {...args} lineup={LINEUP} defaultRosterOpen />,
      }}
    />
  ),
  play: async ({ canvas }) => {
    const region = (name: string) => within(canvas.getByRole('region', { name }))

    const pressed = async (instance: string, name: string) => {
      for (const other of ['Going', 'Maybe', "Can't"]) {
        await expect(region(instance).getByRole('button', { name: other })).toHaveAttribute(
          'aria-pressed',
          other === name ? 'true' : 'false',
        )
      }
    }
    const heroSection = (name: string) => canvas.getByRole('region', { name }).querySelector('section')!
    await expect(heroSection('Set by a teammate')).toHaveAttribute('data-set-by-teammate')
    await expect(region('Set by a teammate').getByText('A teammate set your answer')).toBeInTheDocument()
    await expect(heroSection('Going')).not.toHaveAttribute('data-set-by-teammate')
    await expect(region('Going').queryByText('A teammate set your answer')).not.toBeInTheDocument()

    await expect(region('Going').getByText(/10 going · you're in/)).toBeInTheDocument()
    await pressed('Going', 'Going')

    await expect(region('Not going').getByText(/10 going · you're out/)).toBeInTheDocument()
    await pressed('Not going', "Can't")

    await expect(region('Maybe').getByText(/10 going · you said maybe/)).toBeInTheDocument()
    await pressed('Maybe', 'Maybe')

    for (const name of ['Going', 'Maybe', "Can't"]) {
      await expect(region('Saving').getByRole('button', { name })).toBeDisabled()
    }

    await expect(region('Starting today').getByText('11h')).toBeInTheDocument()

    const heroGradient = (instance: string) =>
      getComputedStyle(canvas.getByRole('region', { name: instance }).querySelector('section')!).backgroundImage
    // Under white ink the type colour is darkened 20% so the text clears 4.5:1 (lib/hero-ink):
    // blue #225C9C becomes #1B4A7D, the brand green becomes green-dark.
    await expect(heroGradient('Type colour')).toContain('rgb(27, 74, 125)')
    await expect(heroGradient('Type without colour')).toContain('rgb(29, 126, 86)')

    const heroOf = (instance: string) => canvas.getByRole('region', { name: instance }).querySelector('section')!
    await expect(getComputedStyle(heroOf('Type colour')).color).toBe('rgb(255, 255, 255)')
    await expect(getComputedStyle(heroOf('Light type colour')).color).toBe('rgb(29, 27, 23)')
    await expect(getComputedStyle(region('Light type colour').getByRole('button', { name: 'Going' })).color).toBe(
      'rgb(29, 27, 23)',
    )

    await expect(region('Readiness covered').getByText('Lineup set')).toBeInTheDocument()
    await expect(region('Readiness covered').getByText(/10 going · you're in/)).toBeInTheDocument()
    await expect(region('Readiness covered').getByText('Lineup')).toBeInTheDocument()
    await expect(region('Readiness covered').queryByText(/\d+ of \d+ covered/)).not.toBeInTheDocument()

    await expect(region('Readiness short').getByText('1 spot open')).toBeInTheDocument()

    await expect(region('Readiness critical').getByText('Missing 2 positions')).toBeInTheDocument()

    await expect(region('Readiness tally only').getAllByText(/\bgoing\b/)).toHaveLength(1)

    const notTrackedStatus = region('Readiness not tracked').getByText(/10 going · you're in/)
    await expect(
      region('Readiness not tracked').queryByText(/spot|spots|Lineup set|Full|more needed/),
    ).not.toBeInTheDocument()
    const row = notTrackedStatus.parentElement!
    await expect(row.getBoundingClientRect().height).toBe(notTrackedStatus.getBoundingClientRect().height)

    await expect(region('Lineup open').getByRole('button', { name: /Hide who's coming/ })).toHaveAttribute(
      'aria-expanded',
      'true',
    )
    await expect(region('Lineup open').getByRole('button', { name: /^Sanne/ })).toBeInTheDocument()
  },
}

// Picture owned by Data — behavioural only (ADR-0032 §1, §3). Two instances: the default hero for
// the RSVP spies and the hit-test geometry, and a saving one — held, so its tap must report nothing —
// checked first, before the default instance's own taps put a call on the shared spy.
export const Interactions: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
  render: (args) => (
    <Stack
      items={{
        Default: <NextEventHeroView {...args} lineup={LINEUP} defaultRosterOpen />,
        Saving: <NextEventHeroView {...args} isSaving />,
      }}
    />
  ),
  play: async ({ canvas, userEvent, args }) => {
    const region = (name: string) => within(canvas.getByRole('region', { name }))
    const defaultRegion = canvas.getByRole('region', { name: 'Default' })

    const cardLink = within(defaultRegion).getByRole('link', { name: EVENT.title })
    const hero = defaultRegion.querySelector('section')!

    for (const passive of [
      within(defaultRegion).getByText('Next up'),
      within(defaultRegion).getByText('2d'),
      within(defaultRegion).getByText(/20:00/),
      within(defaultRegion).getByText(EVENT.location!),
      within(defaultRegion).getByText(EVENT.description!),
      within(defaultRegion).getByText(/10 going/),
    ]) {
      await expect(topmostAtCentreOf(passive)).toBe(cardLink)
    }

    const { left, bottom, width } = hero.getBoundingClientRect()
    await expect(document.elementFromPoint(left + width / 2, bottom - 4)).toBe(cardLink)

    for (const name of ['Going', 'Maybe', "Can't"]) {
      const button = within(defaultRegion).getByRole('button', { name })
      await expect(topmostAtCentreOf(button)?.closest('button')).toBe(button)
    }

    const disclosure = within(defaultRegion).getByRole('button', { name: /Hide who's coming/ })
    await expect(topmostAtCentreOf(disclosure)?.closest('button')).toBe(disclosure)
    const chip = within(defaultRegion).getByRole('button', { name: /^Sanne/ })
    await expect(topmostAtCentreOf(chip)?.closest('button')).toBe(chip)

    await expect(within(defaultRegion).getAllByRole('link')).toEqual([cardLink])

    await userEvent.click(region('Saving').getByRole('button', { name: 'Going' }))
    await expect(args.onRespond).not.toHaveBeenCalled()

    await userEvent.click(region('Default').getByRole('button', { name: 'Going' }))
    await expect(args.onRespond).toHaveBeenLastCalledWith('ATTENDING')
    await userEvent.click(region('Default').getByRole('button', { name: 'Maybe' }))
    await expect(args.onRespond).toHaveBeenLastCalledWith('MAYBE')
    await userEvent.click(region('Default').getByRole('button', { name: "Can't" }))
    await expect(args.onRespond).toHaveBeenLastCalledWith('ABSENT')
  },
}
