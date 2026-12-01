import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, within } from 'storybook/test'
import { Stack } from '@shared/testing/stack'
import { JoinTeamView } from './JoinTeamView'

// JoinTeamView is the presentational paste-your-invite UI behind the /onboarding/join route
// container. It owns no state of its own (value/onChange are controlled by the container so the
// route can hand the same raw text to a retried submit); it does own the token parsing (via the pure
// parse-invite-token) so onSubmit always receives the bare token, never the raw pasted URL.
const meta = {
  title: 'features/join-team/JoinTeamView',
  component: JoinTeamView,
  args: { value: '', onChange: fn(), onSubmit: fn() },
} satisfies Meta<typeof JoinTeamView>

export default meta

type Story = StoryObj<typeof meta>

export const Data: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByLabelText('Invite link')).toHaveValue('')
    await expect(canvas.getByRole('button', { name: 'Join' })).toBeDisabled()
    await expect(canvas.getByText("I don't have a link")).toBeInTheDocument()
  },
}

export const Shells: Story = {
  render: (args) => (
    <Stack
      items={{
        Submitting: <JoinTeamView {...args} value="abc123" submitting />,
        Error: (
          <JoinTeamView
            {...args}
            value="abc123"
            error="That invite link didn't work — it may be invalid or expired. Ask your team admin for a fresh one."
          />
        ),
        // The native <details> disclosure opened — driven via play, since the view owns no prop for it.
        'No link fallback open': <JoinTeamView {...args} />,
      }}
    />
  ),
  play: async ({ canvas, userEvent }) => {
    const region = (name: string) => within(canvas.getByRole('region', { name }))

    await expect(region('Submitting').getByRole('button', { name: 'Joining…' })).toBeDisabled()
    await expect(region('Error').getByRole('alert')).toHaveTextContent('invalid or expired')

    await userEvent.click(region('No link fallback open').getByText("I don't have a link"))
    await expect(
      await region('No link fallback open').findByText(/Ask your team's captain or admin/),
    ).toBeInTheDocument()
  },
}

export const Interactions: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
  render: (args) => (
    <Stack
      items={{
        Typing: <JoinTeamView {...args} />,
        'Ready to submit': (
          <JoinTeamView {...args} value="https://app.teambalance.nl/invite/abc123?utm=share" />
        ),
        'No link fallback': <JoinTeamView {...args} />,
      }}
    />
  ),
  play: async ({ canvas, userEvent, args }) => {
    const region = (name: string) => within(canvas.getByRole('region', { name }))

    await userEvent.type(region('Typing').getByLabelText('Invite link'), 'abc')
    await expect(args.onChange).toHaveBeenCalled()

    const submitButton = region('Ready to submit').getByRole('button', { name: 'Join' })
    await expect(submitButton).toBeEnabled()
    await userEvent.click(submitButton)
    await expect(args.onSubmit).toHaveBeenCalledWith('abc123')

    await userEvent.click(region('No link fallback').getByText("I don't have a link"))
    await expect(
      await region('No link fallback').findByText(/Ask your team's captain or admin/),
    ).toBeInTheDocument()
    await expect(
      region('No link fallback').getByRole('link', { name: 'Create a team' }),
    ).toBeInTheDocument()
  },
}
