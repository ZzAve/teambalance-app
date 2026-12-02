import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, screen, within } from 'storybook/test'
import { Stack } from '@shared/testing/stack'
import { appColumn } from '@shared/testing/app-column-decorator'
import { appShell } from '../../../../storybook-support/app-shell-decorator'
import { dutchMode, pageModes } from '../../../../.storybook/modes'
import { AccountSignInView } from './AccountSignInView'

// Passkeys is a container that fetches, so every story turns it off (`showPasskeys: false`) to hold
// the network line; PasskeysView has its own stories. A Personal Photo is the inline PHOTO, so no story requests one.
const shell = appShell('account', 'Account and sign-in', '/account')

const PHOTO =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><rect width="256" height="256" fill="#2f6f4f"/>' +
      '<circle cx="128" cy="104" r="48" fill="#f2c14e"/><rect x="56" y="168" width="144" height="88" rx="64" fill="#f2c14e"/></svg>',
  )

const meta = {
  title: 'features/account/AccountSignInView',
  component: AccountSignInView,
  parameters: shell.parameters,
  args: {
    userId: 'u1',
    displayName: 'Alex',
    email: 'alex@example.com',
    showPasskeys: false,
    onUploadPersonalPhoto: fn(),
    onRemovePersonalPhoto: fn(),
    onCopyPhotoToTeam: fn(),
    onDismissCopyPhoto: fn(),
  },
} satisfies Meta<typeof AccountSignInView>

export default meta

type Story = StoryObj<typeof meta>

export const Data: Story = {
  decorators: shell.decorators,
  parameters: { chromatic: { modes: { ...pageModes, ...dutchMode } } },
  play: async ({ canvas, globals }) => {
    if (globals.locale === 'nl') {
      await expect(canvas.getByText('Dit geldt voor je account, in elk team.')).toBeInTheDocument()
      await expect(canvas.getByText('Persoonlijke foto')).toBeInTheDocument()
      return
    }
    await expect(canvas.getByText('This applies to your account, in every team.')).toBeInTheDocument()
    // One title, in the header beside the back link.
    await expect(canvas.getAllByRole('heading', { name: 'Account and sign-in' })).toHaveLength(1)
    await expect(canvas.getByRole('link', { name: 'Back' })).toHaveAttribute('href', '/account')
    await expect(canvas.getByText('alex@example.com')).toBeInTheDocument()
    await expect(canvas.getByRole('button', { name: 'Upload photo' })).toBeInTheDocument()
    await expect(canvas.queryByRole('button', { name: 'Remove photo' })).not.toBeInTheDocument()
  },
}

export const Shells: Story = {
  decorators: appColumn.decorators,
  render: (args) => (
    <Stack
      items={{
        'Photo copy offer': <AccountSignInView {...args} personalPhotoUrl={PHOTO} copyPhotoTeamName="Setpoint VT" />,
        'Photo upload failed': (
          <AccountSignInView {...args} photoErrorMessage="That photo is too large. Please pick another one." />
        ),
      }}
    />
  ),
  play: async ({ canvas }) => {
    const region = (name: string) => within(canvas.getByRole('region', { name }))

    const offer = region('Photo copy offer')
    await expect(offer.getByText('Use this photo in Setpoint VT too?')).toBeInTheDocument()
    await expect(canvas.getByRole('region', { name: 'Photo copy offer' }).querySelector('img')).toHaveAttribute('src', PHOTO)
    await expect(offer.getByRole('button', { name: 'Change photo' })).toBeInTheDocument()
    await expect(offer.getByRole('button', { name: 'Remove photo' })).toBeInTheDocument()

    const failed = region('Photo upload failed')
    await expect(failed.getByText('That photo is too large. Please pick another one.')).toBeInTheDocument()
    await expect(failed.queryByText(/Use this photo in/)).not.toBeInTheDocument()
  },
}

export const Interactions: Story = {
  decorators: shell.decorators,
  parameters: { chromatic: { disableSnapshot: true } },
  args: { personalPhotoUrl: PHOTO, copyPhotoTeamName: 'Setpoint VT' },
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Use in Setpoint VT' }))
    await expect(args.onCopyPhotoToTeam).toHaveBeenCalledOnce()
    await userEvent.click(canvas.getByRole('button', { name: 'Not now' }))
    await expect(args.onDismissCopyPhoto).toHaveBeenCalledOnce()
    await userEvent.click(canvas.getByRole('button', { name: 'Remove photo' }))
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancel' }))
    await expect(args.onRemovePersonalPhoto).not.toHaveBeenCalled()
    await userEvent.click(canvas.getByRole('button', { name: 'Remove photo' }))
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Remove' }))
    await expect(args.onRemovePersonalPhoto).toHaveBeenCalledOnce()
  },
}
