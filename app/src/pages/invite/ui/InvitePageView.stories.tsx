import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, within } from 'storybook/test'
import { withRouter } from '@shared/testing/router-decorator'
import { Stack } from '@shared/testing/stack'
import { InvitePageView } from './InvitePageView'

const CLAIM = {
  teamName: 'Heren 3',
  memberId: 'sanne',
  displayName: 'Sanne de Vries',
  shirtNumber: 7,
  position: 'Setter',
}
const TITLE = 'Join Heren 3 as Sanne de Vries'

const meta = {
  title: 'pages/invite/InvitePageView',
  component: InvitePageView,
  decorators: [withRouter],
  args: {
    state: 'form',
    isSending: false,
    sendFailed: false,
    email: '',
    teamHref: '/t/heren-3/events',
    onSubmit: fn(),
    onConfirm: fn(),
    onRetry: fn(),
  },
} satisfies Meta<typeof InvitePageView>

export default meta

type Story = StoryObj<typeof meta>

export const Data: Story = {
  render: (args) => (
    <Stack
      items={{
        Claim: <InvitePageView {...args} claim={CLAIM} />,
        'Team invite': <InvitePageView {...args} />,
        Confirm: <InvitePageView {...args} state="confirm" claim={CLAIM} />,
      }}
    />
  ),
  play: async ({ canvas }) => {
    const region = (name: string) => within(canvas.getByRole('region', { name }))
    const claim = region('Claim')
    await expect(claim.getByRole('heading', { name: TITLE })).toBeInTheDocument()
    await expect(claim.getByText('SD')).toBeInTheDocument()
    await expect(claim.getByText('7')).toBeInTheDocument()
    // The Team is named in the heading only.
    await expect(claim.getByText('Setter')).toBeInTheDocument()
    await expect(claim.queryByText(/· Heren 3/)).not.toBeInTheDocument()
    await expect(region('Confirm').getByRole('heading', { name: TITLE })).toBeInTheDocument()
    await expect(region('Confirm').getByRole('button', { name: 'Join as Sanne de Vries' })).toBeInTheDocument()
    await expect(region('Confirm').queryByRole('textbox')).not.toBeInTheDocument()
    await expect(region('Team invite').getByRole('heading', { name: "You're invited" })).toBeInTheDocument()
    await expect(region('Team invite').getByText(/Enter your email to join the team/)).toBeInTheDocument()
  },
}

export const Shells: Story = {
  render: (args) => (
    <Stack
      items={{
        Loading: <InvitePageView {...args} state="loading" />,
        'Load error': <InvitePageView {...args} state="loadError" />,
        Joining: <InvitePageView {...args} state="joining" claim={CLAIM} />,
        Sending: <InvitePageView {...args} isSending />,
        'Send failed': <InvitePageView {...args} sendFailed />,
        Sent: <InvitePageView {...args} state="sent" email="sanne@example.com" claim={CLAIM} />,
        Invalid: <InvitePageView {...args} state="invalid" />,
        'Already a member': <InvitePageView {...args} state="alreadyMember" />,
      }}
    />
  ),
  play: async ({ canvas, args, userEvent }) => {
    const region = (name: string) => within(canvas.getByRole('region', { name }))
    await expect(region('Loading').getByRole('status')).toBeInTheDocument()
    await expect(region('Loading').queryByRole('textbox')).not.toBeInTheDocument()
    await expect(region('Load error').getByText("Couldn't load this invite.")).toBeInTheDocument()
    await userEvent.click(region('Load error').getByRole('button', { name: 'Retry' }))
    await expect(args.onRetry).toHaveBeenCalledTimes(1)
    await expect(region('Joining').getByRole('status')).toHaveTextContent('Joining Heren 3 as Sanne de Vries…')
    await expect(region('Sending').getByRole('button', { name: 'Sending…' })).toBeDisabled()
    await expect(region('Send failed').getByRole('alert')).toBeInTheDocument()
    await expect(region('Sent').getByText(/join Heren 3 as Sanne de Vries/)).toBeInTheDocument()
    await expect(region('Invalid').getByRole('heading', { name: 'Invite link invalid' })).toBeInTheDocument()
    await expect(
      region('Already a member').getByRole('heading', { name: 'You already have a member in this team' }),
    ).toBeInTheDocument()
    await expect(region('Already a member').getByRole('link', { name: 'Go to the team' })).toHaveAttribute(
      'href',
      '/t/heren-3/events',
    )
    await expect(region('Invalid').getByText(/Ask your team admin for a new link\./)).toBeInTheDocument()
  },
}

export const Interactions: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
  args: { claim: CLAIM },
  render: (args) => (
    <Stack
      items={{
        Form: <InvitePageView {...args} />,
        Confirm: <InvitePageView {...args} state="confirm" />,
      }}
    />
  ),
  play: async ({ canvas, args, userEvent }) => {
    const email = canvas.getByLabelText('Email')
    const submit = canvas.getByRole('button', { name: 'Send magic link' })
    // No complaint before the field was touched.
    await userEvent.click(email)
    await expect(canvas.queryByRole('alert')).not.toBeInTheDocument()
    await userEvent.type(email, 'sanne')
    await userEvent.tab()
    await expect(canvas.getByRole('alert')).toHaveTextContent('Enter a valid email address.')
    await userEvent.click(submit)
    await expect(args.onSubmit).not.toHaveBeenCalled()

    await userEvent.type(email, '@example.com')
    await expect(canvas.queryByRole('alert')).not.toBeInTheDocument()
    await userEvent.click(submit)
    await expect(args.onSubmit).toHaveBeenCalledWith('sanne@example.com')

    await expect(args.onConfirm).not.toHaveBeenCalled()
    await userEvent.click(canvas.getByRole('button', { name: 'Join as Sanne de Vries' }))
    await expect(args.onConfirm).toHaveBeenCalledTimes(1)
  },
}
