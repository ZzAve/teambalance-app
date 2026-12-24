import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, waitFor, within } from 'storybook/test'
import { Stack } from '@shared/testing/stack'
import { ClaimLinkCardView } from './ClaimLinkCardView'

const meta = {
  title: 'features/share-claim-link/ClaimLinkCardView',
  component: ClaimLinkCardView,
  args: {
    name: 'Sanne de Vries',
    isLoading: false,
    isError: false,
    onRetry: fn(),
    expiresAt: null,
    copied: false,
    remade: false,
    shareFailed: false,
    isSharing: false,
    isRemaking: false,
    isRevoking: false,
    actionError: false,
    onShare: fn(),
    onRemint: fn(),
    onRevoke: fn(),
  },
} satisfies Meta<typeof ClaimLinkCardView>

export default meta

type Story = StoryObj<typeof meta>

const EXPIRES = '2026-12-30T12:00:00Z'

export const Data: Story = {
  render: (args) => (
    <Stack
      items={{
        'No link': <ClaimLinkCardView {...args} />,
        Live: <ClaimLinkCardView {...args} expiresAt={EXPIRES} />,
      }}
    />
  ),
  play: async ({ canvas }) => {
    const region = (name: string) => within(canvas.getByRole('region', { name }))
    await expect(region('No link').getByRole('button', { name: 'Share claim link' })).toBeInTheDocument()
    await expect(region('No link').queryByRole('button', { name: 'Revoke' })).not.toBeInTheDocument()
    await expect(region('Live').getByText(/expires (30 December|December 30)/)).toBeInTheDocument()
    await expect(region('Live').getByText(/The first person who signs in with it becomes Sanne de Vries/)).toBeInTheDocument()
    await expect(region('Live').queryByRole('button', { name: 'Share claim link' })).not.toBeInTheDocument()
    // The link itself is never shown.
    await expect(canvas.queryByRole('textbox')).not.toBeInTheDocument()
  },
}

export const Shells: Story = {
  render: (args) => (
    <Stack
      items={{
        Loading: <ClaimLinkCardView {...args} isLoading />,
        'Load error': <ClaimLinkCardView {...args} isError />,
        Sharing: <ClaimLinkCardView {...args} isSharing />,
        Remaking: <ClaimLinkCardView {...args} expiresAt={EXPIRES} isRemaking />,
        Revoking: <ClaimLinkCardView {...args} expiresAt={EXPIRES} isRevoking />,
        Copied: <ClaimLinkCardView {...args} expiresAt={EXPIRES} copied />,
        Remade: <ClaimLinkCardView {...args} expiresAt={EXPIRES} remade />,
        'Share failed': <ClaimLinkCardView {...args} expiresAt={EXPIRES} shareFailed />,
        'Action error': <ClaimLinkCardView {...args} actionError />,
      }}
    />
  ),
  play: async ({ canvas, args, userEvent }) => {
    const region = (name: string) => within(canvas.getByRole('region', { name }))
    await expect(region('Loading').getByRole('status')).toBeInTheDocument()
    await expect(region('Loading').queryByRole('button')).not.toBeInTheDocument()
    await expect(region('Load error').getByText("Couldn't load the claim link.")).toBeInTheDocument()
    await expect(region('Load error').queryByRole('button', { name: 'Share claim link' })).not.toBeInTheDocument()
    await userEvent.click(region('Load error').getByRole('button', { name: 'Retry' }))
    await expect(args.onRetry).toHaveBeenCalledTimes(1)
    await expect(region('Sharing').getByRole('button', { name: 'Sharing…' })).toBeDisabled()
    await expect(region('Remaking').getByRole('button', { name: 'Making…' })).toBeDisabled()
    await expect(region('Remaking').getByRole('button', { name: 'Revoke' })).toBeDisabled()
    await expect(region('Revoking').getByRole('button', { name: 'Revoking…' })).toBeDisabled()
    await expect(region('Revoking').getByRole('button', { name: 'Share again' })).toBeDisabled()
    await expect(region('Copied').getByRole('status')).toHaveTextContent('Copied!')
    await expect(region('Remade').getByRole('status')).toHaveTextContent('New link made. The old one no longer works.')
    // The live region is there before it has anything to say, so the message is announced.
    await expect(region('Sharing').getByRole('status')).toBeEmptyDOMElement()
    await expect(region('Share failed').getByRole('alert')).toHaveTextContent("Couldn't share the link.")
    await expect(region('Action error').getByRole('alert')).toHaveTextContent('Something went wrong.')
  },
}

export const Interactions: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
  render: (args) => (
    <Stack
      items={{
        'No link': <ClaimLinkCardView {...args} />,
        Live: <ClaimLinkCardView {...args} expiresAt={EXPIRES} />,
      }}
    />
  ),
  play: async ({ canvas, args, userEvent }) => {
    const region = (name: string) => within(canvas.getByRole('region', { name }))
    const dialog = within(document.body)

    await userEvent.click(region('No link').getByRole('button', { name: 'Share claim link' }))
    await expect(args.onShare).toHaveBeenCalledTimes(1)
    await userEvent.click(region('Live').getByRole('button', { name: 'Share again' }))
    await expect(args.onShare).toHaveBeenCalledTimes(2)
    await userEvent.click(region('Live').getByRole('button', { name: 'Make new link' }))
    await expect(args.onRemint).toHaveBeenCalledTimes(1)
    await userEvent.click(region('Live').getByRole('button', { name: 'Revoke' }))
    await expect(args.onRevoke).not.toHaveBeenCalled()
    await userEvent.click(await dialog.findByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(region('Live').getByRole('button', { name: 'Revoke' })).toHaveFocus())
    await userEvent.click(region('Live').getByRole('button', { name: 'Revoke' }))
    await userEvent.click(await dialog.findByRole('button', { name: 'Revoke link' }))
    await expect(args.onRevoke).toHaveBeenCalledTimes(1)
    // The spy leaves the card as it was. In the app the button is disabled by now and the card takes focus.
    await waitFor(() => expect(region('Live').getByRole('button', { name: 'Revoke' })).toHaveFocus())
  },
}
