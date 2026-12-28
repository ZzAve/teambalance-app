import { useState, type ComponentProps } from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, within } from 'storybook/test'
import type { AttendanceEntry } from '@shared/api/events'
import { makeAttendee, makeRoster, makeSubstitute, NO_ROSTER } from '@shared/testing/event-fixtures'
import { Stack } from '@shared/testing/stack'
import { EventLineupPanel } from './EventLineupPanel'

const SQUAD: AttendanceEntry[] = [
  makeAttendee('u-anna', 'Anna Bakker', 'Setter', { hasAccount: false }),
  makeAttendee('u-bram', 'Bram de Vries', 'Setter'),
  makeAttendee('u-carmen', 'Carmen Jansen', 'Setter', { state: 'ABSENT' }),

  makeAttendee('u-daan', 'Daan Willems', 'Outside'),
  makeAttendee('u-eva', 'Eva Smit', 'Outside'),
  makeAttendee('u-femke', 'Femke Koning', 'Outside'),
  makeAttendee('u-gijs', 'Gijs Mulder', 'Outside'),
  makeAttendee('u-hanna', 'Hanna Vos', 'Outside'),
  makeAttendee('u-iris', 'Iris Kok', 'Outside'),
  makeAttendee('u-ivo', 'Ivo Peters', 'Outside', { state: 'MAYBE' }),
  makeAttendee('u-julia', 'Julia Meijer', 'Outside', { state: 'NOT_RESPONDED' }),

  makeAttendee('u-koen', 'Koen Bos', 'Middle'),
  makeAttendee('u-lotte', 'Lotte Dijkstra', 'Middle', { state: 'MAYBE' }),
  makeAttendee('u-mees', 'Mees van Dam', 'Middle', { state: 'NOT_RESPONDED' }),

  makeAttendee('u-nina', 'Nina Hendriks', 'Libero', { state: 'ABSENT' }),

  makeAttendee('u-pien', 'Pien Groot', 'Coach'),

  makeAttendee('u-quinn', 'Quinn Aalders', 'Unassigned', { state: 'MAYBE' }),
  makeAttendee('u-roos', 'Roos Timmer', 'Unassigned', { state: 'NOT_RESPONDED' }),
]

const SUBSTITUTES = [
  makeSubstitute('sub-jan', 'Jan de Vries', {
    position: { id: 'p-libero', label: 'Libero' },
    state: 'MAYBE',
    changedBy: 'u-eva',
  }),
  makeSubstitute('sub-femke', 'Femke Dekker', { changedBy: 'u-eva' }),
]

const POSITIONS = [
  { id: 'p-setter', label: 'Setter', required: 2, attending: 2, kind: 'PLAYING' as const },
  { id: 'p-outside', label: 'Outside', required: 4, attending: 6, kind: 'PLAYING' as const },
  { id: 'p-middle', label: 'Middle', required: 2, attending: 1, kind: 'PLAYING' as const },
  { id: 'p-libero', label: 'Libero', required: 1, attending: 0, kind: 'PLAYING' as const },
  { id: 'p-coach', label: 'Coach', required: undefined, attending: 1, kind: 'STAFF' as const },
]

function LivePanel(props: ComponentProps<typeof EventLineupPanel>) {
  const [attendances, setAttendances] = useState(props.attendances)
  return (
    <EventLineupPanel
      {...props}
      attendances={attendances}
      onRespond={(userId, state) => {
        props.onRespond(userId, state)
        setAttendances((current) => current.map((a) => (a.userId === userId ? { ...a, state } : a)))
      }}
    />
  )
}

const meta = {
  title: 'widgets/event-panel/EventLineupPanel',
  component: EventLineupPanel,
  args: {
    attendances: SQUAD,
    roster: makeRoster({ positions: POSITIONS, totalAttending: 11, totalTarget: undefined }),
    currentUserId: 'u-eva',
    substitutes: SUBSTITUTES,
    onRespond: fn(),
    onCallInSubstitutes: fn(),
    onSetSubstituteState: fn(),
    onTakeOffSubstitute: fn(),
  },
  // Card width: the panel lives inside an event card in a list, which is the width its chips have to
  // wrap and cap against. Judging it any wider would hide the only layout pressure it is under.
  decorators: [
    (Story) => (
      <div className="mx-auto w-full max-w-[360px] rounded-2xl border border-border/40 bg-card p-3.5">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof EventLineupPanel>

export default meta
type Story = StoryObj<typeof meta>

// Picture owned by the page composite (pages/EventsPageView) — behavioural only (ADR-0032 §3).
export const Data: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
  play: async ({ canvas }) => {
    await expect(canvas.getAllByText(/^\d+ of \d+$/).length).toBeGreaterThan(0)
    await expect(canvas.getByText(/^\d+ of \d+, plus 2 extra$/)).toBeInTheDocument()
    await expect(canvas.getByText(/^\d+ of \d+, needs 1 more$/)).toBeInTheDocument()
    await expect(canvas.getByText(/^0 of \d+, nobody yet$/)).toBeInTheDocument()
    await expect(canvas.getByText('Still open: Middle, Libero')).toBeInTheDocument()
    await expect(canvas.getByRole('button', { name: /Jan de Vries, substitute — Maybe/ })).toBeInTheDocument()
    await expect(canvas.getByRole('button', { name: /Femke Dekker, substitute — Going/ })).toBeInTheDocument()
    const marked = canvas.getByRole('button', { name: /^Anna Bakker, no account — Going/ })
    await expect(marked.querySelector('[data-slot="no-account"]')).toBeInTheDocument()
    // The badge's ring reaches past the chip's edge, so the chip must not clip it.
    await expect(getComputedStyle(marked).overflow).toBe('visible')
    await expect(canvas.getByText(/ · 1 sub( · |$)/)).toBeInTheDocument()
  },
}

export const Shells: Story = {
  render: (args) => (
    <Stack
      items={{
        'Nobody yet': (
          <EventLineupPanel
            {...args}
            attendances={[]}
            substitutes={[]}
            roster={makeRoster({ positions: [], totalAttending: 0 })}
          />
        ),
        'A position nobody plays': (
          <EventLineupPanel
            {...args}
            attendances={[makeAttendee('u-nina', 'Nina Hendriks', 'Libero', { state: 'ABSENT' })]}
            roster={makeRoster({ positions: [POSITIONS[3]], totalAttending: 0 })}
          />
        ),
        'Headcount only': (
          <EventLineupPanel
            {...args}
            roster={makeRoster({ positions: [POSITIONS[4]], totalAttending: 11, totalTarget: 12 })}
          />
        ),
        'Untracked social': <EventLineupPanel {...args} roster={makeRoster({ ...NO_ROSTER, totalAttending: 11 })} />,
        'Crowded position collapsed': <EventLineupPanel {...args} />,
        'Crowded position expanded': <EventLineupPanel {...args} />,
        Pending: <EventLineupPanel {...args} pending />,
        // An API from before `hasAccount` sends no such field: that is not "no account".
        'Old API': (
          <EventLineupPanel
            {...args}
            attendances={[makeAttendee('u-old', 'Olga Smit', 'Setter', { hasAccount: undefined as unknown as boolean })]}
            substitutes={[]}
          />
        ),
      }}
    />
  ),
  play: async ({ canvas, userEvent }) => {
    const region = (name: string) => within(canvas.getByRole('region', { name }))

    await expect(region('Nobody yet').getByText('Nobody has answered yet.')).toBeInTheDocument()

    await expect(region('A position nobody plays').getByText(/^0 of \d+, nobody yet$/)).toBeInTheDocument()
    await expect(
      region('A position nobody plays').getByRole('button', { name: /Nina Hendriks — Can't/ }),
    ).toBeInTheDocument()

    await expect(region('Headcount only').getByText(/ · 1 Coach$/)).toBeInTheDocument()

    await expect(region('Untracked social').queryByText(/going|covered/)).not.toBeInTheDocument()

    await expect(
      region('Crowded position collapsed').getByRole('button', { name: /^Show \d+ more in Outside$/ }),
    ).toBeInTheDocument()
    await expect(
      region('Crowded position collapsed').queryByRole('button', { name: /Iris Kok/ }),
    ).not.toBeInTheDocument()

    // Expand the twin instance and leave it open — this is the frame the snapshot keeps.
    await userEvent.click(
      region('Crowded position expanded').getByRole('button', { name: /^Show \d+ more in Outside$/ }),
    )
    await expect(
      region('Crowded position expanded').getByRole('button', { name: /Hanna Vos — Going/ }),
    ).toBeInTheDocument()
    await expect(
      region('Crowded position expanded').getByRole('button', { name: /Iris Kok — Going/ }),
    ).toBeInTheDocument()
    await expect(
      region('Crowded position expanded').getByRole('button', { name: 'Show fewer in Outside' }),
    ).toBeInTheDocument()

    await expect(region('Old API').getByRole('button', { name: /^Olga Smit — Going/ })).toBeInTheDocument()

    await userEvent.click(region('Pending').getByRole('button', { name: /Lotte Dijkstra/ }))
    await expect(
      await within(document.body).findByRole('button', { name: 'Going' }),
    ).toBeDisabled()
    // The sheet is a portal with fixed positioning: a disabled toggle can't auto-close it by
    // answering, so close it explicitly or it is still open — on top of every other section — in
    // the frame this story snapshots.
    await userEvent.keyboard('{Escape}')
    await expect(within(document.body).queryByRole('dialog')).not.toBeInTheDocument()
  },
}

// Picture owned by the page composite (pages/EventsPageView) — behavioural only (ADR-0032 §3).
export const Interactions: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
  render: (args) => (
    <Stack
      items={{
        Squad: <EventLineupPanel {...args} />,
        'Live count': <LivePanel {...args} />,
      }}
    />
  ),
  play: async ({ canvas, userEvent, args }) => {
    const region = (name: string) => within(canvas.getByRole('region', { name }))
    const body = within(document.body)

    await userEvent.click(region('Squad').getByRole('button', { name: /^Show \d+ more in Outside$/ }))
    await expect(region('Squad').getByRole('button', { name: /Iris Kok — Going/ })).toBeInTheDocument()
    await userEvent.click(region('Squad').getByRole('button', { name: 'Show fewer in Outside' }))
    await expect(region('Squad').queryByRole('button', { name: /Iris Kok/ })).not.toBeInTheDocument()

    // Answering for a teammate — the sheet is portalled out of the canvas, so it is queried from the
    // document (as the manage-positions dialogs are).
    await userEvent.click(region('Squad').getByRole('button', { name: /Lotte Dijkstra — Maybe/ }))
    const teammateSheet = await body.findByRole('dialog')
    await expect(teammateSheet).toHaveTextContent('Lotte Dijkstra')
    await expect(teammateSheet).toHaveTextContent('Middle · currently maybe · you are answering for them')
    await userEvent.click(body.getByRole('button', { name: 'Going' }))
    await expect(args.onRespond).toHaveBeenCalledWith('u-lotte', 'ATTENDING')

    await userEvent.click(region('Squad').getByRole('button', { name: /Eva Smit \(you\) — Going/ }))
    const selfSheet = await body.findByRole('dialog')
    await expect(selfSheet).toHaveTextContent('Outside · currently going')
    await expect(selfSheet).not.toHaveTextContent('answering for them')
    await userEvent.click(body.getByRole('button', { name: "Can't" }))
    await expect(args.onRespond).toHaveBeenCalledWith('u-eva', 'ABSENT')

    const plus = region('Squad').getByRole('button', { name: 'Find a Libero' })
    plus.scrollIntoView({ block: 'center' })
    const plusBox = plus.getBoundingClientRect()
    const reachY = (44 - plusBox.height) / 2 - 1
    const reachX = (44 - plusBox.width) / 2 - 1
    const midX = plusBox.left + plusBox.width / 2
    const midY = plusBox.top + plusBox.height / 2
    for (const [x, y] of [
      [midX, plusBox.top - reachY],
      [midX, plusBox.bottom + reachY],
      [plusBox.left - reachX, midY],
      [plusBox.right + reachX, midY],
    ]) {
      await expect(document.elementFromPoint(x, y)).toBe(plus)
    }
    await userEvent.click(plus)
    await expect(args.onCallInSubstitutes).toHaveBeenCalledWith({ id: 'p-libero', label: 'Libero' })
    await userEvent.click(region('Squad').getByRole('button', { name: 'Call in substitutes' }))
    await expect(args.onCallInSubstitutes).toHaveBeenCalledWith(null)

    // A Substitute's chip opens the Substitute sheet, never the Member answer sheet: that one writes
    // Member attendance, and a Substitute's id must not reach it (ADR-0033).
    await userEvent.click(region('Squad').getByRole('button', { name: /Jan de Vries, substitute — Maybe/ }))
    const subSheet = within(await body.findByRole('dialog', { name: 'Jan de Vries' }))
    await expect(subSheet.getByText('Substitute · Libero · set by Eva Smit')).toBeInTheDocument()
    await expect(subSheet.queryByText(/answering for them/)).not.toBeInTheDocument()
    await userEvent.click(subSheet.getByRole('button', { name: 'Going' }))
    await expect(args.onSetSubstituteState).toHaveBeenCalledWith('sub-jan', 'ATTENDING')
    await userEvent.click(region('Squad').getByRole('button', { name: /Jan de Vries, substitute/ }))
    await userEvent.click(
      within(await body.findByRole('dialog', { name: 'Jan de Vries' })).getByRole('button', { name: 'Take off this event' }),
    )
    await expect(args.onTakeOffSubstitute).toHaveBeenCalledWith('sub-jan')
    await expect(args.onRespond).not.toHaveBeenCalledWith('sub-jan', expect.anything())

    await expect(region('Live count').getByText(/needs 1 more$/)).toBeInTheDocument()
    await expect(region('Live count').getByText('Still open: Middle, Libero')).toBeInTheDocument()
    await userEvent.click(region('Live count').getByRole('button', { name: /Lotte Dijkstra — Maybe/ }))
    await userEvent.click(body.getByRole('button', { name: 'Going' }))
    await expect(region('Live count').queryByText(/needs 1 more$/)).not.toBeInTheDocument()
    await expect(region('Live count').getByText('Still open: Libero')).toBeInTheDocument()
  },
}
