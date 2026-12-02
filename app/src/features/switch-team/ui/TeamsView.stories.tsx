import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, userEvent, within } from 'storybook/test'
import type { TeamRef } from '@shared/api/teams'
import { Stack } from '@shared/testing/stack'
import { RequestTeamView } from '@features/request-team/ui/RequestTeamView'
import { TeamsView } from './TeamsView'

const SETPOINT: TeamRef = { id: 't1', name: 'Setpoint VT', slug: 'setpoint-vt' }
const TOVO: TeamRef = { id: 't2', name: 'Tovo Heren 5', slug: 'tovo-heren-5' }

const meta = {
  title: 'features/switch-team/TeamsView',
  component: TeamsView,
  args: {
    teams: [SETPOINT],
    activeTeam: SETPOINT,
    onSelect: fn(), onJoin: fn(),
    requestTeam: <RequestTeamView onSubmit={fn()} onOpenCreateTeam={fn()} onRetry={fn()} />,
  },
} satisfies Meta<typeof TeamsView>

export default meta

type Story = StoryObj<typeof meta>

export const Data: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('heading', { name: 'Teams' })).toBeInTheDocument()
    await expect(canvas.getByRole('heading', { name: 'Your teams' })).toBeInTheDocument()
    await expect(canvas.getByRole('heading', { name: 'Join or create' })).toBeInTheDocument()
    await expect(canvas.getByText('Setpoint VT')).toBeInTheDocument()
    await expect(canvas.getByText('Active')).toBeInTheDocument()
    await expect(canvas.getByText('Join with an invite link')).toBeInTheDocument()
    await expect(canvas.getByRole('heading', { name: 'Request a team' })).toBeInTheDocument()
  },
}

export const Shells: Story = {
  render: (args) => (
    <Stack
      items={{
        'Multiple teams': <TeamsView {...args} teams={[SETPOINT, TOVO]} activeTeam={SETPOINT} />,
      }}
    />
  ),
  play: async ({ canvas }) => {
    const region = within(canvas.getByRole('region', { name: 'Multiple teams' }))
    await expect(region.getAllByText('Active')).toHaveLength(1)
    await expect(region.getByText('Tovo Heren 5')).toBeInTheDocument()
  },
}

export const Interactions: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
  render: (args) => (
    <Stack
      items={{
        Single: <TeamsView {...args} />,
        Multiple: <TeamsView {...args} teams={[SETPOINT, TOVO]} activeTeam={SETPOINT} />,
      }}
    />
  ),
  play: async ({ canvas, args }) => {
    const region = (name: string) => within(canvas.getByRole('region', { name }))

    await userEvent.click(region('Single').getByText('Join with an invite link'))
    await expect(args.onJoin).toHaveBeenCalled()

    await userEvent.click(region('Multiple').getByText('Tovo Heren 5'))
    await expect(args.onSelect).toHaveBeenCalledWith('tovo-heren-5')
  },
}
