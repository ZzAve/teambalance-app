import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, within } from 'storybook/test'
import { makeEvent } from '@shared/testing/event-fixtures'
import { Stack } from '@shared/testing/stack'
import type { EligibleTypeGroup } from '../lib/group-by-type'
import { BulkAttendBarView } from './BulkAttendBarView'

const group = (typeId: string, typeName: string, count: number): EligibleTypeGroup => ({
  typeId,
  typeName,
  events: Array.from({ length: count }, (_, i) => makeEvent({ id: `${typeId}-${i}` })),
})

const meta = {
  title: 'features/bulk-attend/BulkAttendBarView',
  component: BulkAttendBarView,
  args: {
    groups: [group('et-training', 'Training', 12), group('et-match', 'Match', 3)],
    onAttend: fn(),
  },
} satisfies Meta<typeof BulkAttendBarView>

export default meta

type Story = StoryObj<typeof meta>

export const Data: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('button', { name: 'Mark me going for 12 trainings' })).toBeInTheDocument()
    await expect(canvas.getByRole('button', { name: 'Mark me going for 3 matches' })).toBeInTheDocument()
  },
}

export const Shells: Story = {
  render: (args) => (
    <Stack
      items={{
        Hidden: <BulkAttendBarView {...args} groups={[]} />,
        'Single type': <BulkAttendBarView {...args} groups={[group('et-training', 'Training', 8)]} />,
        'Many types': (
          <BulkAttendBarView
            {...args}
            groups={[
              group('et-training', 'Training', 9),
              group('et-match', 'Match', 4),
              group('et-social', 'Social', 2),
              group('et-tournament', 'Tournament', 1),
            ]}
          />
        ),
        // While any batch is in flight every button is disabled: a second batch would replace the
        // first one's callbacks, so the first tap's Undo toast would never appear.
        Pending: <BulkAttendBarView {...args} pending pendingTypeId="et-training" />,
      }}
    />
  ),
  play: async ({ canvas }) => {
    const region = (name: string) => within(canvas.getByRole('region', { name }))

    await expect(region('Hidden').queryByRole('button')).not.toBeInTheDocument()
    await expect(region('Single type').getByRole('status')).toBeEmptyDOMElement()

    await expect(
      region('Single type').getByRole('button', { name: 'Mark me going for 8 trainings' }),
    ).toBeInTheDocument()
    await expect(region('Single type').getAllByRole('button')).toHaveLength(1)

    await expect(region('Many types').getAllByRole('button')).toHaveLength(4)
    await expect(
      region('Many types').getByRole('button', { name: 'Mark me going for 1 tournament' }),
    ).toBeInTheDocument()

    // The tapped type says it is saving, and the wait is announced.
    await expect(region('Pending').getByRole('button', { name: 'Saving your answers…' })).toBeDisabled()
    await expect(region('Pending').getByRole('status')).toHaveTextContent('Saving your answers…')
    await expect(
      region('Pending').getByRole('button', { name: 'Mark me going for 3 matches' }),
    ).toBeDisabled()
  },
}

export const Interactions: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
  play: async ({ canvas, args, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Mark me going for 3 matches' }))
    await expect(args.onAttend).toHaveBeenCalledWith('et-match')
  },
}
