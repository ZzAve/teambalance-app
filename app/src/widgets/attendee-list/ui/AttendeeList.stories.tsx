import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, within } from 'storybook/test'
import type { AttendanceEntry } from '@shared/api/events'
import { makeRoster, NO_ROSTER } from '@shared/testing/event-fixtures'
import { Stack } from '@shared/testing/stack'
import { appColumn } from '@shared/testing/app-column-decorator'
import { AttendeeList } from './AttendeeList'

const att = (
  userId: string,
  displayName: string,
  role: string,
  overrides: Partial<AttendanceEntry> = {},
): AttendanceEntry => ({
  id: userId,
  userId,
  displayName,
  role,
  state: 'ATTENDING',
  changedBy: undefined,
  updatedAt: undefined,
  photoVersion: undefined, hasAccount: true,
  ...overrides,
})

// Matches makeRoster(): Setter 2/2, Libero 1/1, Middle 1 of 2 — a mix of answers so the tints and the
// collapsed pills (green / gold / red / neutral) all show, and one Unassigned member, last.
const ROSTER_PEOPLE: AttendanceEntry[] = [
  att('u-set1', 'Sanne', 'Setter'),
  att('u-set2', 'Sofia', 'Setter', { state: 'MAYBE' }),
  att('u-lib', 'Lars', 'Libero'),
  att('u-mid1', 'Milan', 'Middle'),
  att('u-mid2', 'Mees', 'Middle', { state: 'ABSENT', hasAccount: false }),
  att('u-un', 'Uwe', 'Unassigned', { state: 'NOT_RESPONDED' }),
]

const meta = {
  title: 'widgets/attendee-list/AttendeeList',
  component: AttendeeList,
  args: {
    attendees: ROSTER_PEOPLE,
    roster: makeRoster(),
    onRespond: fn(),
    onFindSubstitute: fn(),
  },
  decorators: [
    (Story) => (
      <div className="overflow-hidden rounded-lg border border-border/40 bg-card">
        <Story />
      </div>
    ),
    ...appColumn.decorators,
  ],
  parameters: appColumn.parameters,
} satisfies Meta<typeof AttendeeList>

export default meta

type Story = StoryObj<typeof meta>

export const Data: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
  play: async ({ canvas }) => {
    const heading = (name: string) => within(canvas.getByRole('heading', { name }).parentElement!)

    // Setter's two people are one Going and one Maybe, so the fraction counts the *attending* member
    // rather than the roster's server-side 2/2: the heading can never contradict the rows beneath it.
    await expect(heading('Setter').getByText('1 of 2, needs 1 more')).toBeInTheDocument()
    await expect(heading('Libero').getByText('1 of 1')).toBeInTheDocument()
    await expect(heading('Middle').getByText('1 of 2, needs 1 more')).toBeInTheDocument()

    await expect(canvas.getByRole('button', { name: 'Find a Setter · 1 open' })).toBeInTheDocument()
    await expect(canvas.getByRole('button', { name: 'Find a Middle · 1 open' })).toBeInTheDocument()
    await expect(canvas.queryByRole('button', { name: /Find a Libero/ })).not.toBeInTheDocument()

    const headings = canvas.getAllByRole('heading').map((h) => h.textContent)
    expect(headings.at(-1)).toContain('Unassigned')
    await expect(heading('Unassigned').queryByText(/ of |needs|extra|none/)).not.toBeInTheDocument()

    await expect(canvas.getByRole('button', { name: /Sanne — Going/ })).toBeInTheDocument()
    await expect(canvas.getByRole('button', { name: /^Mees, no account — Can't/ })).toBeInTheDocument()
    await expect(canvas.getAllByText('no account')).toHaveLength(1)
    await expect(
      canvas.getByRole('button', { name: /^Mees, no account/ }).querySelector('[data-slot="no-account"]'),
    ).toBeInTheDocument()
    await expect(within(document.body).queryByRole('dialog')).not.toBeInTheDocument()
  },
}

export const Shells: Story = {
  render: (args) => (
    <Stack
      items={{
        'Flat when no positions': (
          <AttendeeList
            {...args}
            roster={NO_ROSTER}
            attendees={[att('u-a', 'Sanne', 'Unassigned'), att('u-b', 'Lars', 'Unassigned')]}
          />
        ),
        Empty: <AttendeeList {...args} attendees={[]} roster={NO_ROSTER} />,
        'Your row': <AttendeeList {...args} currentUserId="u-set1" />,
        Attribution: (
          <AttendeeList
            {...args}
            roster={NO_ROSTER}
            attendees={[
              att('u-bob', 'Bob', 'Unassigned', { changedBy: 'u-tim' }),
              att('u-me', 'Me', 'Unassigned', { changedBy: 'u-me' }),
              att('u-tim', 'Tim de Vries', 'Unassigned'),
            ]}
          />
        ),
        // An API from before `hasAccount` sends no such field: that is not "no account".
        'Old API': (
          <AttendeeList
            {...args}
            roster={NO_ROSTER}
            attendees={[att('u-old', 'Olga', 'Unassigned', { hasAccount: undefined as unknown as boolean })]}
          />
        ),
        ReadOnly: <AttendeeList {...args} onRespond={undefined} onFindSubstitute={undefined} />,
      }}
    />
  ),
  play: async ({ canvas }) => {
    const region = (name: string) => within(canvas.getByRole('region', { name }))

    await expect(region('Flat when no positions').queryByRole('heading')).not.toBeInTheDocument()
    await expect(
      region('Flat when no positions').getByRole('button', { name: /Sanne — Going/ }),
    ).toBeInTheDocument()

    await expect(region('Old API').getByRole('button', { name: /^Olga — Going/ })).toBeInTheDocument()
    await expect(region('Old API').queryByText('no account')).not.toBeInTheDocument()

    await expect(region('Empty').getByText('No one')).toBeInTheDocument()

    await expect(region('Your row').getByText('You')).toBeInTheDocument()
    expect(region('Your row').getAllByText('You')).toHaveLength(1)

    await expect(region('Attribution').getByText('set by Tim de Vries')).toBeInTheDocument()
    await expect(region('Attribution').queryByText(/set by Me/)).not.toBeInTheDocument()

    await expect(region('ReadOnly').getByRole('heading', { name: 'Setter' })).toBeInTheDocument()
    await expect(region('ReadOnly').getByText('Sanne')).toBeInTheDocument()
    await expect(region('ReadOnly').getByText('Not responded')).toBeInTheDocument()
    await expect(region('ReadOnly').queryByRole('button')).not.toBeInTheDocument()
    await expect(region('ReadOnly').getByText('no account')).toBeInTheDocument()
  },
}

export const Interactions: Story = {
  args: { history: fn((userId: string) => <p>history of {userId}</p>) },
  parameters: { chromatic: { disableSnapshot: true } },
  render: (args) => (
    <Stack
      items={{
        'Target member': (
          <AttendeeList
            {...args}
            history={undefined}
            attendees={[att('u-bob', 'Bob', 'Setter', { state: 'ATTENDING' })]}
          />
        ),
        'Viewer among teammates': <AttendeeList {...args} currentUserId="u-set1" />,
      }}
    />
  ),
  play: async ({ canvas, userEvent, args }) => {
    const region = (name: string) => within(canvas.getByRole('region', { name }))
    const body = within(document.body)

    // Open Bob's row, then set *his* answer — the write targets Bob, not the viewer. The sheet is a
    // portal, so it lands on document.body rather than inside the canvas.
    await userEvent.click(region('Target member').getByRole('button', { name: /Bob — Going/ }))
    const bobSheet = within(await body.findByRole('dialog'))
    await expect(bobSheet.queryByRole('button', { name: 'Show history' })).not.toBeInTheDocument()
    await userEvent.click(bobSheet.getByRole('button', { name: "Can't" }))
    await expect(args.onRespond).toHaveBeenCalledWith('u-bob', 'ABSENT')

    await userEvent.click(region('Viewer among teammates').getByRole('button', { name: /Sofia — Maybe/ }))
    const sofiaSheet = within(await body.findByRole('dialog'))
    await expect(sofiaSheet.getByText('Sofia')).toBeInTheDocument()
    await expect(
      sofiaSheet.getByText(/Setter · currently maybe · you are answering for them/),
    ).toBeInTheDocument()
    await expect(args.history).not.toHaveBeenCalledWith('u-bob')
    await userEvent.click(sofiaSheet.getByRole('button', { name: 'Show history' }))
    await expect(args.history).toHaveBeenCalledWith('u-set2')
    await expect(sofiaSheet.getByText('history of u-set2')).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    await expect(body.queryByRole('dialog')).not.toBeInTheDocument()

    await userEvent.click(
      region('Viewer among teammates').getByRole('button', { name: /Sanne \(you\) — Going/ }),
    )
    const sanneSheet = within(await body.findByRole('dialog'))
    await expect(sanneSheet.getByText(/Setter · currently going/)).toBeInTheDocument()
    await expect(sanneSheet.queryByText(/answering for them/)).not.toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    await expect(body.queryByRole('dialog')).not.toBeInTheDocument()

    await userEvent.click(region('Viewer among teammates').getByRole('button', { name: /Uwe — Not responded/ }))
    const uweSheet = within(await body.findByRole('dialog'))
    await expect(uweSheet.getByText(/currently not responded/)).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')

    await userEvent.click(region('Viewer among teammates').getByRole('button', { name: 'Find a Middle · 1 open' }))
    await expect(args.onFindSubstitute).toHaveBeenCalledWith({ id: 'pos-middle', label: 'Middle' })
  },
}
