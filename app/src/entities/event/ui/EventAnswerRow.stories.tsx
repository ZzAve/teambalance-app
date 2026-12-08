import { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, within } from 'storybook/test'
import type { Event } from '@shared/api/events'
import { Stack } from '@shared/testing/stack'
import { appColumn } from '@shared/testing/app-column-decorator'
import { makeRoster, NO_ROSTER } from '@shared/testing/event-fixtures'
import { EventAnswerRow } from './EventAnswerRow'

type AttendanceState = Event['myState']

const CARD = 'rounded-md border border-border bg-card p-3.5'
const LONG_NAME_CARD = 'w-[300px] rounded-lg border border-border bg-card p-3.5'

const PANEL = <p>Setter · Sanne, Sofia</p>
const PANEL_TEXT = 'Setter · Sanne, Sofia'

const meta = {
  title: 'entities/event/EventAnswerRow',
  component: EventAnswerRow,
  ...appColumn,
  args: { roster: makeRoster(), myState: 'NOT_RESPONDED', onRespond: fn(), rosterPanel: PANEL },
} satisfies Meta<typeof EventAnswerRow>

export default meta

type Story = StoryObj<typeof meta>

export const Data: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
  render: (args) => (
    <div className={CARD}>
      <EventAnswerRow {...args} />
    </div>
  ),
  play: async ({ canvas }) => {
    await expect(canvas.getByText('Respond')).toBeInTheDocument()
    await expect(canvas.getByText('1 spot open')).toBeInTheDocument()
    await expect(canvas.queryByRole('button', { name: /^Going$/ })).not.toBeInTheDocument()
    await expect(canvas.queryByText(PANEL_TEXT)).not.toBeInTheDocument()
    // One disclosure for the whole row.
    await expect(canvas.getAllByRole('button')).toHaveLength(1)
    await expect(canvas.getByRole('button', { name: /Change your answer or show lineup/ })).toBeInTheDocument()
  },
}

export const Shells: Story = {
  render: (args) => (
    <Stack
      items={{
        Attending: (
          <div className={CARD}>
            <EventAnswerRow {...args} myState="ATTENDING" />
          </div>
        ),
        'Set by teammate': (
          <div className={CARD}>
            <EventAnswerRow {...args} myState="ABSENT" setBy="Tim de Vries" />
          </div>
        ),
        'Long name': (
          <div className={LONG_NAME_CARD}>
            <EventAnswerRow {...args} myState="ATTENDING" setBy="Sophie van Dijk-van der Bergh" />
          </div>
        ),
        'Headcount fallback — off': (
          <div className={CARD}>
            <EventAnswerRow
              {...args}
              roster={makeRoster({ ...NO_ROSTER, totalAttending: 8 })}
              rosterPanel={null}
            />
          </div>
        ),
        'Headcount fallback — tally only': (
          <div className={CARD}>
            <EventAnswerRow
              {...args}
              roster={makeRoster({ state: 'TALLY_ONLY', openSlots: 0, totalAttending: 5, positions: [] })}
            />
          </div>
        ),
        'Roster expanded by default': (
          <div className={CARD}>
            <EventAnswerRow {...args} defaultRosterOpen />
          </div>
        ),
        Pending: (
          <div className={CARD}>
            <EventAnswerRow {...args} defaultRosterOpen myState="ATTENDING" pending />
          </div>
        ),
        'Social expands': (
          <div className={CARD}>
            <EventAnswerRow
              {...args}
              roster={makeRoster({ ...NO_ROSTER, totalAttending: 8 })}
              rosterPanel={<p>Sanne, Sofia, Lars</p>}
              defaultRosterOpen
            />
          </div>
        ),
      }}
    />
  ),
  play: async ({ canvas }) => {
    const region = (name: string) => within(canvas.getByRole('region', { name }))

    await expect(region('Attending').getByText("You're in")).toBeInTheDocument()

    await expect(
      region('Set by teammate').getByText("Tim de Vries said you're out"),
    ).toBeInTheDocument()
    await expect(
      region('Set by teammate').getByRole('button', { name: /Change your answer/ }),
    ).toBeInTheDocument()

    await expect(region('Long name').getByText(/said you're in/)).toBeInTheDocument()
    await expect(
      region('Long name').getByRole('button', { name: /show lineup/ }),
    ).toBeInTheDocument()

    await expect(region('Headcount fallback — off').getByText('8 going')).toBeInTheDocument()
    await expect(
      region('Headcount fallback — off').queryByRole('button', { name: /show lineup/ }),
    ).not.toBeInTheDocument()

    await expect(region('Headcount fallback — tally only').getByText('5 going')).toBeInTheDocument()

    await expect(region('Roster expanded by default').getByText(PANEL_TEXT)).toBeInTheDocument()
    await expect(
      region('Roster expanded by default').getByRole('button', { name: /Hide answer options and lineup/ }),
    ).toBeInTheDocument()

    await expect(region('Pending').getByText('1 spot open')).toHaveAttribute('aria-busy', 'true')
    await expect(region('Pending').getByRole('button', { name: /^Going$/ })).toBeDisabled()

    const going = region('Roster expanded by default').getByRole('button', { name: /^Going$/ })
    const positions = region('Roster expanded by default').getByText(PANEL_TEXT)
    await expect(going).toBeInTheDocument()
    await expect(positions).toBeInTheDocument()
    await expect(going.getBoundingClientRect().top).toBeLessThan(positions.getBoundingClientRect().top)

    await expect(region('Social expands').getByText('8 going')).toBeInTheDocument()
    await expect(region('Social expands').getByText('Sanne, Sofia, Lars')).toBeInTheDocument()
  },
}

function CollapseOnPickHarness(args: Parameters<typeof EventAnswerRow>[0]) {
  const [state, setState] = useState<AttendanceState>('NOT_RESPONDED')
  return (
    <EventAnswerRow
      {...args}
      myState={state}
      onRespond={(s) => {
        args.onRespond(s)
        setState(s)
      }}
    />
  )
}

export const Interactions: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
  render: (args) => (
    <Stack
      items={{
        'Attendance trigger': (
          <div className={CARD}>
            <EventAnswerRow {...args} onRespond={fn()} />
          </div>
        ),
        'Unnamed teammate': (
          <div className={CARD}>
            <EventAnswerRow {...args} myState="ATTENDING" setBy="a teammate" />
          </div>
        ),
        'Self-set': (
          <div className={CARD}>
            <EventAnswerRow {...args} myState="ATTENDING" />
          </div>
        ),
        'Answer reported': (
          <div className={CARD}>
            <EventAnswerRow {...args} defaultRosterOpen myState="ATTENDING" />
          </div>
        ),
        'Collapse on pick': <CollapseOnPickHarness {...args} />,
        'Kept open on pick': <CollapseOnPickHarness {...args} defaultRosterOpen />,
        'Headcount off answer': (
          <div className={CARD}>
            <EventAnswerRow
              {...args}
              roster={makeRoster({ ...NO_ROSTER, totalAttending: 8 })}
              rosterPanel={null}
              onRespond={fn()}
            />
          </div>
        ),
        'Headcount tally answer': (
          <div className={CARD}>
            <EventAnswerRow
              {...args}
              roster={makeRoster({ state: 'TALLY_ONLY', openSlots: 0, totalAttending: 5, positions: [] })}
            />
          </div>
        ),
        'Roster collapsed': (
          <div className={CARD}>
            <EventAnswerRow {...args} defaultRosterOpen={false} />
          </div>
        ),
        'Roster expanded — collapse': (
          <div className={CARD}>
            <EventAnswerRow {...args} defaultRosterOpen />
          </div>
        ),
        'No panel': (
          <div className={CARD}>
            <EventAnswerRow {...args} roster={makeRoster({ ...NO_ROSTER, totalAttending: 8 })} rosterPanel={null} />
          </div>
        ),
      }}
    />
  ),
  play: async ({ canvas, userEvent, args }) => {
    const region = (name: string) => within(canvas.getByRole('region', { name }))

    await userEvent.click(region('Attendance trigger').getByRole('button', { name: /Change your answer/ }))
    await expect(region('Attendance trigger').getByRole('button', { name: /^Going$/ })).toBeInTheDocument()
    await expect(region('Attendance trigger').getByText(PANEL_TEXT)).toBeInTheDocument()

    await expect(
      region('Unnamed teammate').getByText("a teammate said you're in"),
    ).toBeInTheDocument()

    await expect(region('Self-set').getByText("You're in")).toBeInTheDocument()
    await expect(region('Self-set').queryByText(/ said /)).not.toBeInTheDocument()

    await expect(
      region('Answer reported').getByRole('button', { name: /^Going$/ }),
    ).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(region('Answer reported').getByRole('button', { name: /^Maybe$/ }))
    await expect(args.onRespond).toHaveBeenLastCalledWith('MAYBE')

    await expect(region('Collapse on pick').getByText('Respond')).toBeInTheDocument()
    await userEvent.click(region('Collapse on pick').getByRole('button', { name: /Change your answer/ }))
    await userEvent.click(region('Collapse on pick').getByRole('button', { name: /^Going$/ }))
    await expect(region('Collapse on pick').queryByRole('button', { name: /^Going$/ })).not.toBeInTheDocument()
    await expect(region('Collapse on pick').queryByText(PANEL_TEXT)).not.toBeInTheDocument()
    await expect(region('Collapse on pick').getByText("You're in")).toBeInTheDocument()
    await expect(args.onRespond).toHaveBeenLastCalledWith('ATTENDING')

    // `Keep open` holds the panel open through a pick, so the lineup shows the new answer.
    await userEvent.click(region('Kept open on pick').getByRole('button', { name: /^Maybe$/ }))
    await expect(region('Kept open on pick').getByRole('button', { name: /^Maybe$/ })).toHaveAttribute('aria-pressed', 'true')
    await expect(region('Kept open on pick').getByText(PANEL_TEXT)).toBeInTheDocument()
    await expect(args.onRespond).toHaveBeenLastCalledWith('MAYBE')

    await userEvent.click(region('Headcount off answer').getByRole('button', { name: /Change your answer/ }))
    await expect(region('Headcount off answer').getByRole('button', { name: /^Going$/ })).toBeInTheDocument()

    await userEvent.click(region('Headcount tally answer').getByRole('button', { name: /show lineup/ }))
    await expect(region('Headcount tally answer').getByText(PANEL_TEXT)).toBeInTheDocument()

    await expect(region('Roster collapsed').queryByText(PANEL_TEXT)).not.toBeInTheDocument()
    await expect(
      region('Roster collapsed').getByRole('button', { name: /show lineup/ }),
    ).toBeInTheDocument()

    await userEvent.click(region('Roster expanded — collapse').getByRole('button', { name: /Hide answer options and lineup/ }))
    await expect(region('Roster expanded — collapse').queryByText(PANEL_TEXT)).not.toBeInTheDocument()

    await expect(region('No panel').getByText('8 going')).toBeInTheDocument()
    await expect(region('No panel').queryByRole('button', { name: /show/i })).not.toBeInTheDocument()
  },
}
