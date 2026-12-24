import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, waitFor, within } from 'storybook/test'
import { appColumn } from '@shared/testing/app-column-decorator'
import { withRouter } from '@shared/testing/router-decorator'
import { Stack } from '@shared/testing/stack'
import { AddMemberView } from './AddMemberView'

const meta = {
  title: 'pages/add-member/AddMemberView',
  component: AddMemberView,
  decorators: [...appColumn.decorators, withRouter],
  parameters: { ...appColumn.parameters, router: { initialEntries: ['/t/setpoint-vt/team/add'] } },
  args: { positions: [], isSaving: false, onSubmit: fn(), onCancel: fn(), onRetry: fn() },
} satisfies Meta<typeof AddMemberView>

export default meta

type Story = StoryObj<typeof meta>

export const Data: Story = {
  args: {
    positions: [
      { id: 'p1', label: 'Setter', kind: 'PLAYING' },
      { id: 'p2', label: 'Libero', kind: 'PLAYING' },
    ],
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByLabelText('Display name')).toHaveValue('')
    await expect(canvas.getByLabelText('Display name')).toHaveAttribute('placeholder', 'Name')
    await expect(canvas.getByRole('button', { name: 'Add' })).toBeInTheDocument()
    await expect(canvas.getByLabelText('Shirt number')).toHaveValue('')
    await expect(canvas.getByLabelText('Position')).toBeInTheDocument()
  },
}

// 'Name taken' comes first: the form's field ids repeat, so labels resolve within the first one.
export const Shells: Story = {
  render: (args) => (
    <Stack
      items={{
        'Name taken': <AddMemberView {...args} errorCode="NAME_TAKEN" />,
        'Save failed': <AddMemberView {...args} errorMessage="You are not allowed to do this." />,
        Saving: <AddMemberView {...args} isSaving />,
        Loading: <AddMemberView {...args} isLoading />,
        Error: <AddMemberView {...args} isError />,
      }}
    />
  ),
  play: async ({ canvas, args, userEvent }) => {
    const region = (name: string) => within(canvas.getByRole('region', { name }))
    await expect(region('Saving').getByRole('button', { name: 'Adding…' })).toBeDisabled()
    await expect(region('Loading').getByRole('status')).toHaveTextContent('Loading…')
    await expect(region('Loading').queryByRole('button', { name: 'Add' })).not.toBeInTheDocument()
    await expect(region('Error').getByText("Couldn't load positions.")).toBeInTheDocument()
    await expect(region('Error').queryByRole('button', { name: 'Add' })).not.toBeInTheDocument()
    await expect(region('Name taken').getByText('That display name is already taken.')).toBeInTheDocument()
    // The router renders the story after play starts, so the form's focus effect can land just after this line.
    await waitFor(() => expect(region('Name taken').getByLabelText('Display name')).toHaveFocus())
    await expect(region('Save failed').getByRole('alert')).toHaveTextContent('You are not allowed to do this.')
    // Last: the click moves focus off the name field, which then shows its own validation instead.
    await userEvent.click(region('Error').getByRole('button', { name: 'Retry' }))
    await expect(args.onRetry).toHaveBeenCalled()
  },
}

export const Interactions: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
  play: async ({ canvas, args, userEvent }) => {
    await userEvent.type(canvas.getByLabelText('Display name'), 'Sanne de Vries')
    await userEvent.type(canvas.getByLabelText('Shirt number'), '7')
    await userEvent.click(canvas.getByRole('button', { name: 'Add' }))
    await expect(args.onSubmit).toHaveBeenCalledWith('Sanne de Vries', null, 7)
  },
}
