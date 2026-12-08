import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, within } from 'storybook/test'
import type { TeamRef } from '@shared/api/act-as'
import { Stack } from '@shared/testing/stack'
import { PlatformTeamsView } from './PlatformTeamsView'

const TEAMS: TeamRef[] = [
  { id: 't1', name: 'Tovo Dames 5', slug: 'tovo-dames-5' },
  { id: 't2', name: 'Tovo Heren 3', slug: 'tovo-heren-3' },
]

const meta = {
  title: 'features/act-as/PlatformTeamsView',
  component: PlatformTeamsView,
  args: { teams: TEAMS, onEnter: fn(), onRetry: fn() },
} satisfies Meta<typeof PlatformTeamsView>

export default meta

type Story = StoryObj<typeof meta>

export const Data: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByText('Tovo Dames 5')).toBeInTheDocument()
    await expect(canvas.getByText('/tovo-heren-3')).toBeInTheDocument()
    await expect(canvas.getAllByRole('button', { name: 'Enter' })).toHaveLength(2)
  },
}

export const Shells: Story = {
  render: (args) => (
    <Stack
      items={{
        Loading: <PlatformTeamsView {...args} isLoading />,
        Error: <PlatformTeamsView {...args} isError />,
        Forbidden: <PlatformTeamsView {...args} isForbidden />,
        Empty: <PlatformTeamsView {...args} teams={[]} />,
        'After a lapse': <PlatformTeamsView {...args} wasExpired />,
        Entering: <PlatformTeamsView {...args} isEntering />,
      }}
    />
  ),
  play: async ({ canvas, args, userEvent }) => {
    const region = (name: string) => within(canvas.getByRole('region', { name }))

    await expect(region('Loading').getByRole('status')).toHaveTextContent('Loading…')
    await expect(region('Loading').queryByRole('button', { name: 'Enter' })).not.toBeInTheDocument()

    await expect(
      region('Error').getByText("Couldn't load teams. Please try again."),
    ).toBeInTheDocument()
    await userEvent.click(region('Error').getByRole('button', { name: 'Retry' }))
    await expect(args.onRetry).toHaveBeenCalled()

    await expect(
      region('Forbidden').getByText("You don't have access to the platform console."),
    ).toBeInTheDocument()
    await expect(region('Forbidden').queryByRole('button', { name: 'Enter' })).not.toBeInTheDocument()

    await expect(region('Empty').getByText('No teams yet.')).toBeInTheDocument()

    await expect(
      region('After a lapse').getByText(/Your act-as ran out after 60 minutes/),
    ).toBeInTheDocument()
    await expect(region('After a lapse').getAllByRole('button', { name: 'Enter' })).toHaveLength(2)

    for (const button of region('Entering').getAllByRole('button', { name: 'Enter' })) {
      await expect(button).toBeDisabled()
    }
  },
}

export const Interactions: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(canvas.getAllByRole('button', { name: 'Enter' })[1])
    await expect(args.onEnter).toHaveBeenCalledWith(TEAMS[1])
  },
}
