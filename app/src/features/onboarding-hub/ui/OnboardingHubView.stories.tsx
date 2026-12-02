import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, within } from 'storybook/test'
import { Stack } from '@shared/testing/stack'
import { RequestTeamView } from '@features/request-team/ui/RequestTeamView'
import { OnboardingHubView } from './OnboardingHubView'

const meta = {
  title: 'features/onboarding-hub/OnboardingHubView',
  component: OnboardingHubView,
  args: { onChooseJoin: fn(), requestTeam: <RequestTeamView onSubmit={fn()} onOpenCreateTeam={fn()} onRetry={fn()} /> },
} satisfies Meta<typeof OnboardingHubView>

export default meta

type Story = StoryObj<typeof meta>

export const Data: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('heading', { name: /Welcome to TeamBalance/ })).toBeInTheDocument()
    await expect(canvas.getByText(/You're signed in, but not on a team yet/)).toBeInTheDocument()
    await expect(canvas.getByRole('heading', { name: 'Request a team' })).toBeInTheDocument()
  },
}

export const Shells: Story = {
  render: (args) => (
    <Stack
      items={{
        'Invite unavailable': <OnboardingHubView {...args} inviteUnavailable />,
      }}
    />
  ),
  play: async ({ canvas }) => {
    const region = within(canvas.getByRole('region', { name: 'Invite unavailable' }))
    await expect(
      region.getByText(/invite link you used has expired or been replaced/),
    ).toBeInTheDocument()
    await expect(region.getByRole('button', { name: /^I have an invite/ })).toBeInTheDocument()
  },
}

export const Interactions: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
  play: async ({ canvas, userEvent, args }) => {
    // The accessible name includes the helper text, so match by substring rather than exact.
    await userEvent.click(canvas.getByRole('button', { name: /^I have an invite/ }))
    await expect(args.onChooseJoin).toHaveBeenCalled()
  },
}
