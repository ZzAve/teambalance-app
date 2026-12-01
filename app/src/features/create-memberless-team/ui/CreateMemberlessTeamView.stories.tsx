import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, within } from 'storybook/test'
import { CreateTeamError } from '@shared/api/teams'
import { Stack } from '@shared/testing/stack'
import { CreateMemberlessTeamView } from './CreateMemberlessTeamView'

const meta = {
  title: 'features/create-memberless-team/CreateMemberlessTeamView',
  component: CreateMemberlessTeamView,
  args: { isPending: false, onSubmit: fn() },
} satisfies Meta<typeof CreateMemberlessTeamView>

export default meta

type Story = StoryObj<typeof meta>

export const Data: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByLabelText('Team name')).toBeInTheDocument()
    await expect(canvas.getByLabelText('Team address')).toBeInTheDocument()
    await expect(canvas.queryByLabelText('Creation code')).not.toBeInTheDocument()
    await expect(canvas.getByRole('button', { name: 'Create team' })).toBeDisabled()
  },
}

export const Shells: Story = {
  render: (args) => (
    <Stack
      items={{
        Pending: <CreateMemberlessTeamView {...args} isPending />,
        'Slug taken': (
          <CreateMemberlessTeamView
            {...args}
            error={new CreateTeamError('SLUG_TAKEN', 'That address is already taken — try another.')}
          />
        ),
        'Generic error': (
          <CreateMemberlessTeamView
            {...args}
            error={new CreateTeamError('GENERIC', 'Something went wrong creating the team. Please try again.')}
          />
        ),
        Created: <CreateMemberlessTeamView {...args} createdName="Tovo Dames 5" />,
      }}
    />
  ),
  play: async ({ canvas }) => {
    const region = (name: string) => within(canvas.getByRole('region', { name }))

    await expect(region('Pending').getByRole('button', { name: 'Creating…' })).toBeDisabled()

    await expect(
      region('Slug taken').getByText('That address is already taken — try another.'),
    ).toBeInTheDocument()

    await expect(region('Generic error').getByRole('alert')).toHaveTextContent(
      'Something went wrong creating the team.',
    )

    await expect(region('Created').getByRole('status')).toHaveTextContent('Created “Tovo Dames 5”.')
  },
}

export const Interactions: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.type(canvas.getByLabelText('Team name'), 'Tovo Dames 5')
    await userEvent.type(canvas.getByLabelText('Team address'), 'Bad Slug')
    await expect(canvas.getByText('Use lowercase letters, numbers, and hyphens.')).toBeInTheDocument()
    await expect(canvas.getByRole('button', { name: 'Create team' })).toBeDisabled()
    await expect(args.onSubmit).not.toHaveBeenCalled()

    await userEvent.clear(canvas.getByLabelText('Team address'))
    await userEvent.type(canvas.getByLabelText('Team address'), 'tovo-dames-5')
    await userEvent.click(canvas.getByRole('button', { name: 'Create team' }))
    await expect(args.onSubmit).toHaveBeenCalledWith({ name: 'Tovo Dames 5', slug: 'tovo-dames-5' })
  },
}
