import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, userEvent, within } from 'storybook/test'
import type { ActAsRecord } from '@shared/api/act-as'
import { Stack } from '@shared/testing/stack'
import { ActAsRecordsView } from './ActAsRecordsView'

const LEFT_DELIBERATELY: ActAsRecord = {
  actorKind: 'PLATFORM_ADMIN',
  enteredAt: '2026-08-20T09:00:00Z',
  lastActiveAt: '2026-08-20T09:40:00Z',
  exitedAt: '2026-08-20T09:45:00Z',
}

const RAN_OUT: ActAsRecord = {
  actorKind: 'PLATFORM_ADMIN',
  enteredAt: '2026-08-18T19:00:00Z',
  lastActiveAt: '2026-08-18T19:20:00Z',
  exitedAt: undefined,
}

const meta = {
  title: 'features/act-as/ActAsRecordsView',
  component: ActAsRecordsView,
  args: { records: [LEFT_DELIBERATELY, RAN_OUT], onRetry: fn() },
} satisfies Meta<typeof ActAsRecordsView>

export default meta

type Story = StoryObj<typeof meta>

export const Data: Story = {
  render: (args) => (
    <Stack
      items={{
        Collapsed: <ActAsRecordsView {...args} />,
        Expanded: <ActAsRecordsView {...args} />,
      }}
    />
  ),
  play: async ({ canvas }) => {
    const region = (name: string) => within(canvas.getByRole('region', { name }))

    const collapsed = region('Collapsed')
    await expect(collapsed.getByText(/worked here 2 times/).closest('details')).not.toHaveAttribute('open')
    await expect(collapsed.getAllByText(/worked in your team/)[0]).not.toBeVisible()

    const expanded = region('Expanded')
    await userEvent.click(expanded.getByText(/worked here 2 times/))
    await userEvent.click(expanded.getAllByText(/worked in your team/)[0])
    await userEvent.click(expanded.getAllByText('Why does this happen?')[0])

    await expect(expanded.getAllByText('Started')[0]).toBeVisible()
    await expect(expanded.getAllByText(/TeamBalance is run by a small team/)[0]).toBeVisible()
  },
}

export const Shells: Story = {
  render: (args) => (
    <Stack
      items={{
        Loading: <ActAsRecordsView {...args} isLoading />,
        Error: <ActAsRecordsView {...args} isError />,
        'Never visited': <ActAsRecordsView {...args} records={[]} />,
        'One visit': <ActAsRecordsView {...args} records={[LEFT_DELIBERATELY]} />,
      }}
    />
  ),
  play: async ({ canvas, args }) => {
    const region = (name: string) => within(canvas.getByRole('region', { name }))

    await expect(region('Loading').getByRole('status')).toHaveTextContent('Loading…')

    await expect(
      region('Error').getByText("Couldn't load platform access. Please try again."),
    ).toBeInTheDocument()
    await userEvent.click(region('Error').getByRole('button', { name: 'Retry' }))
    await expect(args.onRetry).toHaveBeenCalled()

    await expect(
      region('Never visited').getByText('The TeamBalance owner has never worked in your team.'),
    ).toBeInTheDocument()
    await expect(region('Never visited').queryByText(/worked here/)).not.toBeInTheDocument()

    await expect(
      region('One visit').getByText(/worked here once/),
    ).toBeInTheDocument()
  },
}

export const Interactions: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
  render: (args) => (
    <Stack
      items={{
        Records: <ActAsRecordsView {...args} />,
        'Ran out': <ActAsRecordsView {...args} records={[RAN_OUT]} />,
      }}
    />
  ),
  play: async ({ canvas }) => {
    const region = (name: string) => within(canvas.getByRole('region', { name }))

    await userEvent.click(region('Records').getByText(/worked here 2 times/))
    await expect(region('Records').getByText(/worked here 2 times/).closest('details')).toHaveAttribute('open')
    await expect(
      region('Records').getAllByText('The TeamBalance owner worked in your team'),
    ).toHaveLength(2)

    const [first] = region('Records').getAllByText(/worked in your team/)
    await userEvent.click(first)
    await expect(region('Records').getAllByText('Started')[0]).toBeVisible()
    await expect(region('Records').getByText(/when they left/)).toBeVisible()
    await expect(region('Records').getAllByText('An admin of your team')[0]).toBeVisible()

    await userEvent.click(region('Records').getAllByText('Why does this happen?')[0])
    await expect(region('Records').getAllByText(/TeamBalance is run by a small team/)[0]).toBeVisible()
    await expect(region('Records').getAllByText(/whether or not anything changed/)[0]).toBeVisible()

    await userEvent.click(region('Ran out').getByText(/worked here once/))
    await userEvent.click(region('Ran out').getByText(/worked in your team/))
    await expect(region('Ran out').getByText(/when the hour ran out/)).toBeVisible()
    await expect(region('Ran out').queryByText(/when they left/)).not.toBeInTheDocument()
  },
}
