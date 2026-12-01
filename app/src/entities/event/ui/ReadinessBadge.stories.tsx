import type { ReactNode } from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, within } from 'storybook/test'
import { appColumn } from '@shared/testing/app-column-decorator'
import { makeRoster, NO_ROSTER } from '@shared/testing/event-fixtures'
import { Stack } from '@shared/testing/stack'
import { ReadinessBadge } from './ReadinessBadge'

const VARIANTS = {
  covered: { roster: makeRoster({ state: 'LINEUP_SET', openSlots: 0, positions: [] }) },
  short: {
    roster: makeRoster({ state: 'SPOTS_OPEN', positions: [{ id: 'p', label: 'Setter', required: 2, attending: 1, kind: 'PLAYING' }] }),
  },
  critical: {
    roster: makeRoster({ state: 'CRITICAL', positions: [{ id: 'p', label: 'Libero', required: 1, attending: 0, kind: 'PLAYING' }] }),
  },
  headcountFallbackOff: { roster: makeRoster({ ...NO_ROSTER, totalAttending: 8 }) },
  headcountFallbackTallyOnly: {
    roster: makeRoster({ state: 'TALLY_ONLY', openSlots: 0, totalAttending: 5, positions: [] }),
  },
  pending: {
    roster: makeRoster({ state: 'LINEUP_SET', openSlots: 0, positions: [] }),
    pending: true,
  },
  headcountFallbackWithStaff: {
    roster: makeRoster({
      state: 'TALLY_ONLY',
      totalTarget: undefined,
      totalAttending: 12,
      positions: [
        { id: 'pos-setter', label: 'Setter', required: undefined, attending: 11, kind: 'PLAYING' },
        { id: 'pos-trainer', label: 'Trainer', required: undefined, attending: 1, kind: 'STAFF' },
      ],
    }),
  },
}

const meta = {
  title: 'entities/event/ReadinessBadge',
  component: ReadinessBadge,
  ...appColumn,
} satisfies Meta<typeof ReadinessBadge>

export default meta

type Story = StoryObj<typeof meta>

export const Gallery: Story = {
  args: VARIANTS.covered,
  render: () => (
    <Stack
      columns="grid-cols-1"
      items={Object.fromEntries(
        Object.entries(VARIANTS).map(([name, props]): [string, ReactNode] => [
          name,
          <div
            data-testid={`variant-${name}`}
            className="flex items-center justify-end rounded-md border border-border bg-card p-3.5"
          >
            <ReadinessBadge {...props} />
          </div>,
        ]),
      )}
    />
  ),
  play: async ({ canvas }) => {
    const variant = (name: keyof typeof VARIANTS) => within(canvas.getByTestId(`variant-${name}`))

    await expect(variant('covered').getByText('Lineup set')).toBeInTheDocument()
    await expect(variant('short').getByText('1 spot open')).toBeInTheDocument()
    await expect(variant('critical').getByText('Missing a position')).toBeInTheDocument()
    await expect(variant('headcountFallbackOff').getByText('8 going')).toBeInTheDocument()
    await expect(variant('headcountFallbackTallyOnly').getByText('5 going')).toBeInTheDocument()

    const pendingBadge = variant('pending').getByText('Lineup set')
    await expect(pendingBadge).toBeInTheDocument()
    await expect(pendingBadge).toHaveAttribute('aria-busy', 'true')

    await expect(
      variant('headcountFallbackWithStaff').getByText(/11 going \+1 staff/),
    ).toBeInTheDocument()
  },
}
