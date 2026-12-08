import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, within } from 'storybook/test'
import type { Position } from '@shared/api/positions'
import { Stack } from '@shared/testing/stack'
import { EditProfileForm } from './EditProfileForm'

const POSITIONS: Position[] = [
  { id: 'p1', label: 'Setter', kind: 'PLAYING' },
  { id: 'p2', label: 'Libero', kind: 'PLAYING' },
]

const meta = {
  title: 'features/edit-profile/EditProfileForm',
  component: EditProfileForm,
  args: {
    currentName: 'Ada Lovelace',
    positions: [],
    currentPositionId: null,
    isSaving: false,
    onSubmit: fn(),
  },
} satisfies Meta<typeof EditProfileForm>

export default meta

type Story = StoryObj<typeof meta>

export const Data: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByLabelText('Display name')).toHaveValue('Ada Lovelace')
    await expect(canvas.queryByLabelText('Position')).not.toBeInTheDocument()
    await expect(canvas.getByRole('button', { name: 'Save' })).toBeEnabled()
  },
}

export const Shells: Story = {
  render: (args) => (
    <Stack
      items={{
        Saving: <EditProfileForm {...args} isSaving />,
        'Name taken': <EditProfileForm {...args} errorCode="NAME_TAKEN" />,
        'Position required': <EditProfileForm {...args} positions={POSITIONS} currentPositionId={null} />,
        'Position preselected': <EditProfileForm {...args} positions={POSITIONS} currentPositionId="p1" />,
      }}
    />
  ),
  play: async ({ canvas }) => {
    const region = (name: string) => within(canvas.getByRole('region', { name }))

    const save = region('Saving').getByRole('button', { name: 'Saving…' })
    await expect(save).toBeInTheDocument()
    await expect(save).toBeDisabled()

    // The server's refusal is tied to the field it is about, and the field takes focus.
    // By placeholder: the static `displayName` id repeats across this Stack, so the label resolves to
    // the first instance's field.
    const takenName = region('Name taken').getByPlaceholderText('Your name')
    await expect(takenName).toHaveAccessibleDescription('That display name is already taken.')
    await expect(takenName).toHaveAttribute('aria-invalid', 'true')
    await expect(takenName).toHaveFocus()

    await expect(region('Position required').getByLabelText('Position')).toBeInTheDocument()
    await expect(region('Position required').getByRole('button', { name: 'Save' })).toBeDisabled()

    await expect(
      within(region('Position preselected').getByLabelText('Position')).getByText('Setter'),
    ).toBeInTheDocument()
  },
}

export const Interactions: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
  render: (args) => (
    <Stack
      items={{
        Default: <EditProfileForm {...args} />,
        'Name taken': <EditProfileForm {...args} errorCode="NAME_TAKEN" />,
        'Position required': <EditProfileForm {...args} positions={POSITIONS} currentPositionId={null} />,
        'Position preselected': <EditProfileForm {...args} positions={POSITIONS} currentPositionId="p1" />,
      }}
    />
  ),
  play: async ({ canvas, userEvent, args }) => {
    const region = (name: string) => within(canvas.getByRole('region', { name }))

    const nameField = region('Default').getByLabelText('Display name')
    await userEvent.clear(nameField)
    // No error while typing; it appears on blur.
    await expect(nameField).not.toHaveAttribute('aria-describedby')
    await userEvent.tab()
    await expect(nameField).toHaveAccessibleDescription('Display name is required.')
    await userEvent.type(nameField, 'Grace Hopper')
    await expect(nameField).not.toHaveAttribute('aria-describedby')
    await expect(nameField).toHaveValue('Grace Hopper')
    await expect(region('Default').getByRole('button', { name: 'Save' })).toBeEnabled()
    await userEvent.click(region('Default').getByRole('button', { name: 'Save' }))
    await expect(args.onSubmit).toHaveBeenCalledWith('Grace Hopper', null, null)

    // Editing the refused field clears the server's refusal.
    const takenName = region('Name taken').getByPlaceholderText('Your name')
    await expect(takenName).toHaveAccessibleDescription('That display name is already taken.')
    await userEvent.type(takenName, ' B')
    await expect(takenName).not.toHaveAttribute('aria-describedby')

    // Leaving the name field does not flag the position the user has not reached yet.
    await userEvent.click(region('Position required').getByPlaceholderText('Your name'))
    await userEvent.tab()
    await expect(region('Position required').getByLabelText('Position')).not.toHaveAttribute('aria-describedby')

    await userEvent.click(region('Position required').getByLabelText('Position'))
    await userEvent.click(await within(document.body).findByRole('option', { name: 'Libero' }))
    const requiredSave = region('Position required').getByRole('button', { name: 'Save' })
    await expect(requiredSave).toBeEnabled()
    await userEvent.click(requiredSave)
    await expect(args.onSubmit).toHaveBeenLastCalledWith('Ada Lovelace', 'p2', null)

    await userEvent.click(region('Position preselected').getByRole('button', { name: 'Save' }))
    await expect(args.onSubmit).toHaveBeenLastCalledWith('Ada Lovelace', 'p1', null)
  },
}
