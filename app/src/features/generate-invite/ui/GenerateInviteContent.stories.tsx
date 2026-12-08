import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, within } from 'storybook/test'
import { Stack } from '@shared/testing/stack'
import { GenerateInviteContent } from './GenerateInviteContent'

const LINK = 'https://app.teambalance.nl/invite/abc123'

const meta = {
  title: 'features/generate-invite/GenerateInviteContent',
  component: GenerateInviteContent,
  args: {
    isLoading: false,
    isError: false,
    onRetry: fn(),
    link: null,
    copied: false,
    justExpired: false,
    isGenerating: false,
    isRotating: false,
    isExpiring: false,
    actionError: false,
    onCopy: fn(),
    onGenerate: fn(),
    onRotate: fn(),
    onExpire: fn(),
  },
} satisfies Meta<typeof GenerateInviteContent>

export default meta

type Story = StoryObj<typeof meta>

export const Data: Story = {
  args: { link: LINK },
  play: async ({ canvas }) => {
    await expect(canvas.getByDisplayValue(LINK)).toBeInTheDocument()
  },
}

export const Shells: Story = {
  render: (args) => (
    <Stack
      items={{
        Loading: <GenerateInviteContent {...args} isLoading />,
        Error: <GenerateInviteContent {...args} isError />,
        'No link': <GenerateInviteContent {...args} />,
        Generating: <GenerateInviteContent {...args} isGenerating />,
        'Share available': <GenerateInviteContent {...args} link={LINK} canShare />,
        Copied: <GenerateInviteContent {...args} link={LINK} copied />,
        'Copy refused': <GenerateInviteContent {...args} link={LINK} copyFailed />,
        Rotating: <GenerateInviteContent {...args} link={LINK} isRotating />,
        Revoking: <GenerateInviteContent {...args} link={LINK} isExpiring />,
        'Just expired': <GenerateInviteContent {...args} justExpired />,
        'Action error': <GenerateInviteContent {...args} link={LINK} actionError />,
      }}
    />
  ),
  play: async ({ canvas, args, userEvent }) => {
    const region = (name: string) => within(canvas.getByRole('region', { name }))

    await expect(region('Loading').getByRole('status')).toHaveTextContent(/Loading/)
    await expect(region('Error').getByText('Failed to load the invite link.')).toBeInTheDocument()
    await userEvent.click(region('Error').getByRole('button', { name: 'Retry' }))
    await expect(args.onRetry).toHaveBeenCalled()

    await expect(
      region('No link').getByText("This team doesn't have an invite link yet."),
    ).toBeInTheDocument()
    await expect(region('No link').queryByRole('button', { name: 'Copy' })).not.toBeInTheDocument()

    await expect(
      region('Generating').getByRole('button', { name: 'Generating…' }),
    ).toBeDisabled()
    await expect(region('Share available').getByRole('button', { name: 'Share' })).toBeInTheDocument()
    await expect(region('Copied').getByRole('button', { name: 'Copied!' })).toBeInTheDocument()
    await expect(region('Copy refused').getByRole('alert')).toHaveTextContent(
      "Couldn't copy automatically. Copy the link from the field above.",
    )
    await expect(region('Copied').queryByRole('alert')).not.toBeInTheDocument()
    await expect(region('Rotating').getByRole('button', { name: 'Rotating…' })).toBeDisabled()
    await expect(region('Revoking').getByRole('button', { name: 'Revoking…' })).toBeDisabled()

    await expect(
      region('Just expired').getByText(
        'The link has been revoked. New joiners can no longer use it.',
      ),
    ).toBeInTheDocument()
    await expect(
      region('Just expired').queryByRole('button', { name: 'Copy' }),
    ).not.toBeInTheDocument()

    await expect(
      region('Action error').getByText('Something went wrong. Please try again.'),
    ).toBeInTheDocument()
  },
}

export const RevokeConfirmOpen: Story = {
  args: { link: LINK },
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Revoke link' }))
    const dialog = within(document.body)
    await expect(await dialog.findByText('Revoke the invite link?')).toBeInTheDocument()
    await expect(
      dialog.getByText(/old link stops working and no replacement is created/),
    ).toBeInTheDocument()
    await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeInTheDocument()
    await expect(args.onExpire).not.toHaveBeenCalled()
  },
}

export const Interactions: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
  render: (args) => (
    <Stack
      items={{
        'Active link': <GenerateInviteContent {...args} link={LINK} />,
        'Share available': <GenerateInviteContent {...args} link={LINK} canShare />,
        'No link': <GenerateInviteContent {...args} />,
        'Just expired': <GenerateInviteContent {...args} justExpired />,
      }}
    />
  ),
  play: async ({ canvas, userEvent, args }) => {
    const region = (name: string) => within(canvas.getByRole('region', { name }))
    const dialog = within(document.body)

    await userEvent.click(region('Active link').getByRole('button', { name: 'Copy' }))
    await expect(args.onCopy).toHaveBeenCalledTimes(1)
    // Share and Copy are one action (the container shares, or copies where it can't): same callback.
    await userEvent.click(region('Share available').getByRole('button', { name: 'Share' }))
    await expect(args.onCopy).toHaveBeenCalledTimes(2)
    await userEvent.click(region('Active link').getByRole('button', { name: 'Rotate link' }))
    await expect(args.onRotate).toHaveBeenCalled()

    await userEvent.click(region('Active link').getByRole('button', { name: 'Revoke link' }))
    await expect(args.onExpire).not.toHaveBeenCalled()

    await userEvent.click(dialog.getByRole('button', { name: 'Cancel' }))
    await expect(canvas.queryByText('Revoke the invite link?')).not.toBeInTheDocument()
    await expect(args.onExpire).not.toHaveBeenCalled()

    await userEvent.click(region('Active link').getByRole('button', { name: 'Revoke link' }))
    await userEvent.click(await dialog.findByRole('button', { name: 'Revoke link' }))
    await expect(args.onExpire).toHaveBeenCalled()

    // Both no-link and just-expired route through onGenerate — a running total proves each click
    // fired its own call rather than the spy's earlier state leaking through.
    await userEvent.click(region('No link').getByRole('button', { name: 'Generate link' }))
    await expect(args.onGenerate).toHaveBeenCalledTimes(1)

    await userEvent.click(region('Just expired').getByRole('button', { name: 'Generate new link' }))
    await expect(args.onGenerate).toHaveBeenCalledTimes(2)
  },
}
