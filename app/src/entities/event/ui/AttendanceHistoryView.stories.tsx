import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, within } from 'storybook/test'
import { appColumn } from '@shared/testing/app-column-decorator'
import { HISTORY } from '@shared/testing/history-fixtures'
import { Stack } from '@shared/testing/stack'
import { AttendanceHistoryView } from './AttendanceHistoryView'

const meta = {
  title: 'entities/event/AttendanceHistoryView',
  component: AttendanceHistoryView,
  args: { viewerId: 'u-me', onRetry: fn() },
  decorators: appColumn.decorators,
  parameters: appColumn.parameters,
} satisfies Meta<typeof AttendanceHistoryView>

export default meta

type Story = StoryObj<typeof meta>

export const Data: Story = {
  args: { changes: HISTORY },
  play: async ({ canvas }) => {
    const entries = canvas.getAllByRole('listitem')
    await expect(entries).toHaveLength(3)
    await expect(entries[0]).toHaveTextContent(/Can't.*10 Aug.*\d\d:15.*confirmed by you/)
    await expect(entries[1]).toHaveTextContent(/Can't.*9 Aug.*set by Lisa/)
    await expect(entries[2]).toHaveTextContent(/Going.*5 Aug.*by you/)
  },
}

export const Shells: Story = {
  render: (args) => (
    <Stack
      items={{
        Loading: <AttendanceHistoryView {...args} isLoading />,
        Empty: <AttendanceHistoryView {...args} changes={[]} />,
        'Failed refetch': <AttendanceHistoryView {...args} changes={HISTORY} isError />,
      }}
    />
  ),
  play: async ({ canvas }) => {
    const region = (name: string) => within(canvas.getByRole('region', { name }))
    await expect(region('Loading').getByRole('status', { name: 'Loading history' })).toBeInTheDocument()
    await expect(region('Empty').getByText('No answer given yet.')).toBeInTheDocument()
    await expect(region('Empty').queryByRole('list')).not.toBeInTheDocument()
    await expect(region('Failed refetch').getAllByRole('listitem')).toHaveLength(3)
    await expect(region('Failed refetch').queryByRole('alert')).not.toBeInTheDocument()
  },
}

export const Interactions: Story = {
  args: { isError: true },
  parameters: { chromatic: { disableSnapshot: true } },
  play: async ({ canvas, userEvent, args }) => {
    await expect(canvas.getByRole('alert')).toHaveTextContent("Couldn't load the history")
    await userEvent.click(canvas.getByRole('button', { name: /try again|retry/i }))
    await expect(args.onRetry).toHaveBeenCalledOnce()
  },
}
