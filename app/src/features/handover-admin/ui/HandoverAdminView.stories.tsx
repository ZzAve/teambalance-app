import type { Meta, StoryObj } from '@storybook/react-vite'
import type { ComponentProps } from 'react'
import { expect, fn, waitFor, within } from 'storybook/test'
import { Stack } from '@shared/testing/stack'
import { useHandoverActions } from '../lib/handover-action-state'
import { HandoverAdminView } from './HandoverAdminView'

const LINK = 'https://app.teambalance.nl/invite/handover-token-abc'

// Stand-in server for the Lifecycle region: holds the pending mutation's callbacks until the play
// settles them, so the play can look at the screen while an action is in flight.
const server: { settle: ((ok: boolean) => void) | null } = { settle: null }

// The container's action state (the real useHandoverActions) wired onto the View, with the server
// replaced by `server`.
function Lifecycle(props: ComponentProps<typeof HandoverAdminView>) {
  const { state, run } = useHandoverActions()
  const pending = (spy: () => void) => (options: { onSuccess: () => void; onError: () => void }) => {
    spy()
    server.settle = (ok) => (ok ? options.onSuccess() : options.onError())
  }
  return (
    <HandoverAdminView
      {...props}
      link={state.justRevoked ? null : LINK}
      justRevoked={state.justRevoked}
      isCreating={state.pending.kind === 'creating'}
      isRotating={state.pending.kind === 'rotating'}
      isRevoking={state.pending.kind === 'revoking'}
      actionError={state.error}
      onCreate={() => run('creating', pending(props.onCreate))}
      onRotate={() => run('rotating', pending(props.onRotate))}
      onRevoke={() => run('revoking', pending(props.onRevoke))}
    />
  )
}

const meta = {
  title: 'features/handover-admin/HandoverAdminView',
  component: HandoverAdminView,
  args: {
    isLoading: false,
    isError: false,
    onRetry: fn(),
    link: null,
    copied: false,
    justRevoked: false,
    isCreating: false,
    isRotating: false,
    isRevoking: false,
    actionError: false,
    onCopy: fn(),
    onCreate: fn(),
    onRotate: fn(),
    onRevoke: fn(),
  },
} satisfies Meta<typeof HandoverAdminView>

export default meta

type Story = StoryObj<typeof meta>

export const Data: Story = {
  args: { link: LINK },
  play: async ({ canvas }) => {
    await expect(canvas.getByDisplayValue(LINK)).toBeInTheDocument()
    await expect(canvas.getByText(/grants admin and can be used once/)).toBeInTheDocument()
    await expect(
      canvas.queryByRole('button', { name: 'Create admin handover link' }),
    ).not.toBeInTheDocument()
    await expect(canvas.getByRole('button', { name: 'Rotate link' })).toBeInTheDocument()
    await expect(canvas.getByRole('button', { name: 'Revoke link' })).toBeInTheDocument()
  },
}

export const Shells: Story = {
  render: (args) => (
    <Stack
      items={{
        Loading: <HandoverAdminView {...args} isLoading />,
        'Load error': <HandoverAdminView {...args} isError />,
        'No link yet': <HandoverAdminView {...args} />,
        Creating: <HandoverAdminView {...args} isCreating />,
        // Any pending action disables every action button, so two can't race (rotate vs revoke).
        Rotating: <HandoverAdminView {...args} link={LINK} isRotating />,
        'Share available': <HandoverAdminView {...args} link={LINK} canShare />,
        Copied: <HandoverAdminView {...args} link={LINK} copied />,
        'Copy refused': <HandoverAdminView {...args} link={LINK} copyFailed />,
        'Just revoked': <HandoverAdminView {...args} justRevoked />,
        'Action error': <HandoverAdminView {...args} link={LINK} actionError />,
      }}
    />
  ),
  play: async ({ canvas, args, userEvent }) => {
    const region = (name: string) => within(canvas.getByRole('region', { name }))

    await expect(region('Loading').getByRole('status')).toHaveTextContent('Loading…')
    await expect(
      region('Loading').queryByRole('button', { name: 'Create admin handover link' }),
    ).not.toBeInTheDocument()

    await expect(
      region('Load error').getByText('Failed to load the admin link.'),
    ).toBeInTheDocument()
    await userEvent.click(region('Load error').getByRole('button', { name: 'Retry' }))
    await expect(args.onRetry).toHaveBeenCalled()

    await expect(
      region('No link yet').getByRole('button', { name: 'Create admin handover link' }),
    ).toBeInTheDocument()
    await expect(region('No link yet').getByText(/single-use link/)).toBeInTheDocument()

    await expect(region('Creating').getByRole('button', { name: 'Creating…' })).toBeDisabled()
    await expect(region('Rotating').getByRole('button', { name: 'Rotating…' })).toBeDisabled()
    await expect(region('Rotating').getByRole('button', { name: 'Revoke link' })).toBeDisabled()

    await expect(region('Share available').getByRole('button', { name: 'Share' })).toBeInTheDocument()
    await expect(region('Copied').getByRole('button', { name: 'Copied!' })).toBeInTheDocument()
    await expect(region('Copy refused').getByRole('alert')).toHaveTextContent(
      "Couldn't copy automatically. Copy the link from the field above.",
    )
    await expect(region('Copied').queryByRole('alert')).not.toBeInTheDocument()

    await expect(region('Just revoked').getByText(/The link has been revoked/)).toBeInTheDocument()
    await expect(
      region('Just revoked').getByRole('button', { name: 'Create new admin link' }),
    ).toBeInTheDocument()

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
    await expect(args.onRevoke).not.toHaveBeenCalled()
  },
}

export const Interactions: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
  render: (args) => (
    <Stack
      items={{
        'No link': <HandoverAdminView {...args} />,
        'Active link': <HandoverAdminView {...args} link={LINK} />,
        'Share available': <HandoverAdminView {...args} link={LINK} canShare />,
        Lifecycle: <Lifecycle {...args} />,
      }}
    />
  ),
  play: async ({ canvas, userEvent, args }) => {
    const region = (name: string) => within(canvas.getByRole('region', { name }))
    const dialog = within(document.body)

    await userEvent.click(
      region('No link').getByRole('button', { name: 'Create admin handover link' }),
    )
    await expect(args.onCreate).toHaveBeenCalled()

    await userEvent.click(region('Active link').getByRole('button', { name: 'Copy' }))
    await expect(args.onCopy).toHaveBeenCalledTimes(1)
    // Share and Copy are one action (the container shares, or copies where it can't): same callback.
    await userEvent.click(region('Share available').getByRole('button', { name: 'Share' }))
    await expect(args.onCopy).toHaveBeenCalledTimes(2)

    await userEvent.click(region('Active link').getByRole('button', { name: 'Rotate link' }))
    await expect(args.onRotate).toHaveBeenCalled()

    await userEvent.click(region('Active link').getByRole('button', { name: 'Revoke link' }))
    await expect(args.onRevoke).not.toHaveBeenCalled()

    await userEvent.click(dialog.getByRole('button', { name: 'Cancel' }))
    await expect(canvas.queryByText('Revoke the invite link?')).not.toBeInTheDocument()
    await expect(args.onRevoke).not.toHaveBeenCalled()

    await userEvent.click(region('Active link').getByRole('button', { name: 'Revoke link' }))
    await userEvent.click(await dialog.findByRole('button', { name: 'Revoke link' }))
    await expect(args.onRevoke).toHaveBeenCalled()

    // Lifecycle: one action at a time, and a failure is cleared by the next action.
    const lifecycle = region('Lifecycle')
    const settle = (ok: boolean) => {
      server.settle?.(ok)
      server.settle = null
    }
    args.onRotate.mockClear()
    args.onRevoke.mockClear()

    await userEvent.click(lifecycle.getByRole('button', { name: 'Rotate link' }))
    await expect(args.onRotate).toHaveBeenCalledTimes(1)
    // While the rotate is pending, revoke can't start a second request.
    await expect(lifecycle.getByRole('button', { name: 'Rotating…' })).toBeDisabled()
    await expect(lifecycle.getByRole('button', { name: 'Revoke link' })).toBeDisabled()

    settle(false)
    await waitFor(() =>
      expect(lifecycle.getByText('Something went wrong. Please try again.')).toBeInTheDocument(),
    )

    await userEvent.click(lifecycle.getByRole('button', { name: 'Revoke link' }))
    await userEvent.click(await dialog.findByRole('button', { name: 'Revoke link' }))
    await expect(args.onRevoke).toHaveBeenCalledTimes(1)
    // Starting the revoke clears the rotate's error, and rotate is locked while it runs.
    await expect(lifecycle.queryByText('Something went wrong. Please try again.')).not.toBeInTheDocument()
    await expect(lifecycle.getByRole('button', { name: 'Rotate link' })).toBeDisabled()

    settle(true)
    await waitFor(() => expect(lifecycle.getByText(/The link has been revoked/)).toBeInTheDocument())
    await expect(lifecycle.queryByText('Something went wrong. Please try again.')).not.toBeInTheDocument()
    await expect(args.onRotate).toHaveBeenCalledTimes(1)
  },
}
