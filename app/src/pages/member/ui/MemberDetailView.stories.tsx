import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, screen, userEvent, waitFor, within } from 'storybook/test'
import type { Member } from '@shared/api/members'
import type { Position } from '@shared/api/positions'
import { appColumn } from '@shared/testing/app-column-decorator'
import { withRouter } from '@shared/testing/router-decorator'
import { Stack } from '@shared/testing/stack'
import { PaymentAliasesView } from '@features/edit-payment-aliases/ui/PaymentAliasesView'
import { appShell } from '../../../../storybook-support/app-shell-decorator'
import { MemberDetailView } from './MemberDetailView'

const POSITIONS: Position[] = [
  { id: 'p1', label: 'Setter', kind: 'PLAYING' },
  { id: 'p2', label: 'Libero', kind: 'PLAYING' },
]

const ADA: Member = {
  userId: 'u1',
  displayName: 'Ada Lovelace',
  role: 'ADMIN',
  position: POSITIONS[0],
  onboarded: true,
  shirtNumber: 12,
  photoVersion: undefined, hasAccount: true,
}

const shell = appShell('team')

const meta = {
  title: 'pages/member/MemberDetailView',
  component: MemberDetailView,
  parameters: shell.parameters,
  args: {
    member: ADA,
    positions: POSITIONS,
    canEdit: true,
    isEditing: false,
    isSaving: false,
    onEdit: fn(),
    onCancelEdit: fn(),
    onSubmit: fn(),
    canChangePhoto: true,
    canRemovePhoto: true,
    personalPhotoUrl: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=',
    isPhotoSaving: false,
    onUploadPhoto: fn(),
    onUsePersonalPhoto: fn(),
    onRemovePhoto: fn(),
    onChangePosition: fn(),
    onToggleRole: fn(),
    onRemove: fn(),
    teamName: 'Heren 3',
    onUnlink: fn(),
    onRetry: fn(),
  },
} satisfies Meta<typeof MemberDetailView>

export default meta

type Story = StoryObj<typeof meta>

export const Data: Story = {
  decorators: shell.decorators,
  args: {
    paymentAliases: (
      <PaymentAliasesView
        userId="u1"
        aliases={[
          { id: 'a1', name: 'I.M. VISSER', ibanMasked: undefined, hasIban: false },
          { id: 'a2', name: undefined, ibanMasked: 'NL91 •••• •••• ••43 00', hasIban: true },
        ]}
        onCreate={fn()}
        onDelete={fn()}
      />
    ),
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('heading', { level: 1, name: 'Ada Lovelace' })).toBeInTheDocument()
    await expect(canvas.getByLabelText('Shirt number 12')).toBeInTheDocument()
    await expect(canvas.getByText('Admin')).toBeInTheDocument()
    await expect(canvas.getByRole('link', { name: 'Back to team' })).toBeInTheDocument()
    await expect(canvas.getByRole('heading', { level: 2, name: 'Ada Lovelace' })).toBeInTheDocument()
    await expect(canvas.getByRole('button', { name: 'Edit profile' })).toBeInTheDocument()
    await expect(canvas.getByRole('heading', { name: 'Payment matching' })).toBeInTheDocument()
  },
}

// Hosted in the app column rather than the real shell (as EventDetailView's Shells): every View in
// the Stack portals its back link and title into the one header, which would show them all in a row.
// Data proves the real shell; this story's job is the prop shapes, not the chrome.
export const Shells: Story = {
  decorators: [...appColumn.decorators, withRouter],
  render: (args) => (
    <Stack
      items={{
        'Read only': (
          <MemberDetailView
            {...args}
            canEdit={false}
            canChangePhoto={false}
            canRemovePhoto={false}
            // shirtNumber null, as the API sends "no number" (the generated type says undefined).
            member={{ ...ADA, userId: 'u3', displayName: 'Alan Turing', role: 'USER', position: undefined, shirtNumber: null as unknown as undefined }}
          />
        ),
        'Admin, their photo': (
          <MemberDetailView {...args} canEdit canChangePhoto={false} canAdminister canUnlink member={{ ...ADA, photoVersion: 'v1', hasAccount: true }} />
        ),
        Accountless: (
          <MemberDetailView
            {...args}
            canEdit
            canChangePhoto={false}
            canAdminister
            canUnlink
            member={{ ...ADA, userId: 'u5', displayName: 'Sanne de Vries', role: 'USER', hasAccount: false }}
          />
        ),
        // An API from before `hasAccount` sends no such field: that is not "no account".
        'Old API': (
          <MemberDetailView
            {...args}
            canChangePhoto={false}
            canAdminister
            canUnlink
            member={{ ...ADA, userId: 'u3', role: 'USER', hasAccount: undefined as unknown as boolean }}
          />
        ),
        'Last admin refused': (
          <MemberDetailView
            {...args}
            canEdit
            canChangePhoto={false}
            canAdminister
            adminErrorMessage="The team must keep at least one admin."
          />
        ),
        'Unlink blocked': (
          <MemberDetailView
            {...args}
            canChangePhoto={false}
            canAdminister
            canUnlink
            unlinkBlockedReason="A team must keep at least one admin."
          />
        ),
        'Photo upload failed': (
          <MemberDetailView {...args} personalPhotoUrl={undefined} photoErrorMessage="That photo is too large. Please pick another one." />
        ),
        Editing: <MemberDetailView {...args} isEditing errorCode="NUMBER_TAKEN" />,
        'Save failed': <MemberDetailView {...args} isEditing errorCode="NOT_FOUND" errorMessage="Couldn't save: this member is no longer in the team. Go back to Team to see who is." />,
        Loading: <MemberDetailView {...args} member={undefined} isLoading />,
        Error: <MemberDetailView {...args} member={undefined} isError />,
        'Not on the team': <MemberDetailView {...args} member={undefined} />,
      }}
    />
  ),
  play: async ({ canvas, args, userEvent }) => {
    const region = (name: string) => within(canvas.getByRole('region', { name }))

    await expect(region('Read only').queryByRole('button', { name: 'Edit profile' })).not.toBeInTheDocument()
    await expect(region('Read only').getByText('None')).toBeInTheDocument()
    await expect(region('Read only').getAllByText('Unassigned').length).toBeGreaterThan(0)
    await expect(region('Read only').queryByLabelText(/^Shirt number/)).not.toBeInTheDocument()

    await expect(region('Read only').queryByRole('button', { name: /photo/i })).not.toBeInTheDocument()

    await expect(region('Admin, their photo').getByRole('button', { name: 'Remove photo' })).toBeInTheDocument()
    await expect(region('Admin, their photo').queryByRole('button', { name: /upload/i })).not.toBeInTheDocument()
    await expect(region('Admin, their photo').queryByRole('button', { name: 'Use my personal photo' })).not.toBeInTheDocument()
    await expect(region('Admin, their photo').getByRole('heading', { name: 'Admin' })).toBeInTheDocument()
    await expect(region('Admin, their photo').getByRole('button', { name: /^Make member/ })).toBeInTheDocument()
    await expect(region('Admin, their photo').getByRole('button', { name: 'Remove from team' })).toBeInTheDocument()
    await expect(region('Accountless').getByText('No account')).toBeInTheDocument()
    await expect(region('Accountless').getByRole('button', { name: 'Edit profile' })).toBeInTheDocument()
    await expect(region('Accountless').getByRole('button', { name: 'Remove from team' })).toBeInTheDocument()
    await expect(region('Accountless').queryByRole('button', { name: /^Make admin/ })).not.toBeInTheDocument()
    await expect(region('Old API').queryByText('No account')).not.toBeInTheDocument()
    await expect(region('Old API').getByRole('button', { name: /^Make admin/ })).toBeInTheDocument()
    await expect(region('Admin, their photo').queryByText('No account')).not.toBeInTheDocument()
    await expect(region('Last admin refused').getByRole('alert')).toHaveTextContent('The team must keep at least one admin.')
    await expect(region('Read only').queryByRole('heading', { name: 'Admin' })).not.toBeInTheDocument()
    await expect(region('Admin, their photo').getByRole('button', { name: /^Unlink account/ })).toBeEnabled()
    const blocked = region('Unlink blocked').getByRole('button', { name: /^Unlink account/ })
    await expect(blocked).toBeDisabled()
    await expect(within(blocked).getByText('A team must keep at least one admin.')).toBeVisible()
    await expect(region('Accountless').queryByRole('button', { name: /^Unlink account/ })).not.toBeInTheDocument()
    await expect(region('Old API').queryByRole('button', { name: /^Unlink account/ })).not.toBeInTheDocument()
    await expect(region('Photo upload failed').queryByRole('button', { name: 'Remove from team' })).not.toBeInTheDocument()

    await expect(region('Photo upload failed').getByRole('button', { name: 'Upload photo' })).toBeInTheDocument()
    await expect(region('Photo upload failed').queryByRole('button', { name: 'Use my personal photo' })).not.toBeInTheDocument()
    await expect(region('Photo upload failed').queryByRole('button', { name: 'Remove photo' })).not.toBeInTheDocument()
    await expect(region('Photo upload failed').getByText('That photo is too large. Please pick another one.')).toBeInTheDocument()

    await expect(region('Editing').getByLabelText('Shirt number')).toHaveValue('12')
    await expect(region('Editing').getByText('That shirt number is already taken.')).toBeInTheDocument()

    await expect(region('Save failed').getByRole('alert')).toHaveTextContent('no longer in the team')
    await expect(region('Editing').queryByRole('alert')).not.toBeInTheDocument()

    await expect(region('Loading').getByRole('status')).toHaveTextContent('Loading…')
    await expect(region('Error').getByText(/couldn't load this member/i)).toBeInTheDocument()
    await userEvent.click(region('Error').getByRole('button', { name: 'Retry' }))
    await expect(args.onRetry).toHaveBeenCalled()
    await expect(region('Not on the team').getByText('This person is not on the team.')).toBeInTheDocument()
  },
}

export const Interactions: Story = {
  decorators: shell.decorators,
  parameters: { chromatic: { disableSnapshot: true } },
  render: (args) => (
    <Stack
      items={{
        Reading: <MemberDetailView {...args} member={{ ...ADA, photoVersion: 'v1', hasAccount: true }} />,
        Editing: <MemberDetailView {...args} isEditing />,
        Administering: (
          <MemberDetailView
            {...args}
            canChangePhoto={false}
            canAdminister
            member={{ ...ADA, userId: 'u3', displayName: 'Alan Turing', role: 'USER' }}
          />
        ),
        Accountless: (
          <MemberDetailView
            {...args}
            canChangePhoto={false}
            canAdminister
            member={{ ...ADA, userId: 'u5', displayName: 'Sanne de Vries', role: 'USER', hasAccount: false }}
          />
        ),
        Unlinking: (
          <MemberDetailView
            {...args}
            canChangePhoto={false}
            canAdminister
            canUnlink
            member={{ ...ADA, userId: 'u6', displayName: 'Thijs', role: 'USER' }}
          />
        ),
      }}
    />
  ),
  play: async ({ canvas, args }) => {
    const region = (name: string) => within(canvas.getByRole('region', { name }))

    await userEvent.click(region('Reading').getByRole('button', { name: 'Use my personal photo' }))
    let preview = within(await screen.findByRole('dialog'))
    await expect(preview.getByRole('img', { name: 'Your personal photo' })).toBeInTheDocument()
    await userEvent.click(preview.getByRole('button', { name: 'Cancel' }))
    await expect(args.onUsePersonalPhoto).not.toHaveBeenCalled()
    await userEvent.click(region('Reading').getByRole('button', { name: 'Use my personal photo' }))
    preview = within(await screen.findByRole('dialog'))
    await userEvent.click(preview.getByRole('button', { name: 'Use this photo' }))
    await expect(args.onUsePersonalPhoto).toHaveBeenCalledOnce()
    await userEvent.click(region('Reading').getByRole('button', { name: 'Remove photo' }))
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancel' }))
    await expect(args.onRemovePhoto).not.toHaveBeenCalled()
    await userEvent.click(region('Reading').getByRole('button', { name: 'Remove photo' }))
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Remove' }))
    await expect(args.onRemovePhoto).toHaveBeenCalledOnce()
    await expect(region('Reading').getByRole('button', { name: 'Upload a different photo' })).toBeInTheDocument()

    await userEvent.click(region('Reading').getByRole('button', { name: 'Edit profile' }))
    await expect(args.onEdit).toHaveBeenCalledOnce()

    const editing = region('Editing')
    const number = editing.getByLabelText('Shirt number')
    await userEvent.clear(number)
    await userEvent.type(number, '1000')
    await userEvent.tab()
    await expect(editing.getByText('Use a whole number from 0 to 999.')).toBeInTheDocument()
    await expect(editing.getByRole('button', { name: 'Save' })).toBeDisabled()

    await userEvent.clear(number)
    await userEvent.type(number, '07')
    await userEvent.click(editing.getByRole('button', { name: 'Save' }))
    await expect(args.onSubmit).toHaveBeenCalledWith('Ada Lovelace', 'p1', 7)

    await userEvent.clear(number)
    await userEvent.click(editing.getByRole('button', { name: 'Save' }))
    await expect(args.onSubmit).toHaveBeenLastCalledWith('Ada Lovelace', 'p1', null)

    await userEvent.click(editing.getByRole('button', { name: 'Cancel' }))
    await expect(args.onCancelEdit).toHaveBeenCalledOnce()

    const administering = region('Administering')
    await userEvent.click(administering.getByLabelText('Position for Alan Turing'))
    await userEvent.click(await screen.findByRole('option', { name: 'Libero' }))
    await expect(args.onChangePosition).toHaveBeenCalledWith('p2')
    await userEvent.click(administering.getByRole('button', { name: /^Make admin/ }))
    await expect(args.onToggleRole).toHaveBeenCalledOnce()
    await userEvent.click(administering.getByRole('button', { name: 'Remove from team' }))
    let confirm = within(await screen.findByRole('dialog'))
    await expect(confirm.getByText(/Remove Alan Turing from the team\?/)).toBeInTheDocument()
    await userEvent.click(confirm.getByRole('button', { name: 'Cancel' }))
    await expect(args.onRemove).not.toHaveBeenCalled()
    await userEvent.click(administering.getByRole('button', { name: 'Remove from team' }))
    confirm = within(await screen.findByRole('dialog'))
    await userEvent.click(confirm.getByRole('button', { name: 'Remove' }))
    await expect(args.onRemove).toHaveBeenCalledOnce()

    await userEvent.click(region('Accountless').getByRole('button', { name: 'Remove from team' }))
    confirm = within(await screen.findByRole('dialog'))
    await expect(
      confirm.getByText('Remove Sanne de Vries from the team? They will no longer show on the team or its events.'),
    ).toBeInTheDocument()
    await userEvent.click(confirm.getByRole('button', { name: 'Cancel' }))

    await expect(region('Unlinking').getByRole('region', { name: 'Admin' })).toBeInTheDocument()
    const opener = region('Unlinking').getByRole('button', { name: /^Unlink account/ })
    await userEvent.click(opener)
    let unlink = within(await screen.findByRole('dialog', { name: "Unlink Thijs's account?" }))
    // In the description, so a screen reader hears them when the dialog opens.
    const dialog = screen.getByRole('dialog')
    await expect(dialog).toHaveAccessibleDescription(/The account leaves the team right away/)
    await expect(dialog).toHaveAccessibleDescription(/If Thijs was an admin, Thijs becomes a regular member/)
    await expect(dialog).toHaveAccessibleDescription(/invite link can join again as a new member.*make a new invite link/)
    // On a short screen the dialog scrolls instead of pushing its buttons off it.
    await expect(getComputedStyle(dialog).overflowY).toBe('auto')
    await expect(unlink.getByRole('list', { name: 'The member keeps' })).toHaveTextContent('Attendance, past and future')
    await expect(unlink.getByRole('list', { name: 'The account loses' })).toHaveTextContent('Access to Heren 3')
    await userEvent.click(unlink.getByRole('button', { name: 'Cancel' }))
    await expect(args.onUnlink).not.toHaveBeenCalled()
    await waitFor(() => expect(opener).toHaveFocus())
    await userEvent.click(opener)
    unlink = within(await screen.findByRole('dialog'))
    await userEvent.click(unlink.getByRole('button', { name: 'Unlink' }))
    await expect(args.onUnlink).toHaveBeenCalledTimes(1)
  },
}
