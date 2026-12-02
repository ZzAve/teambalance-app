import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, userEvent } from 'storybook/test'
import { Stack } from '@shared/testing/stack'
import { DemoLoginView } from './DemoLoginView'

const meta = {
  title: 'features/demo-login/DemoLoginView',
  component: DemoLoginView,
  args: { onPlay: fn() },
} satisfies Meta<typeof DemoLoginView>

export default meta

type Story = StoryObj<typeof meta>

export const Interactions: Story = {
  play: async ({ canvas, args }) => {
    await expect(canvas.getByText('This is a demo team.')).toBeInTheDocument()
    await userEvent.click(canvas.getByRole('button', { name: 'Play as Sanne (player)' }))
    await expect(args.onPlay).toHaveBeenCalledWith('MEMBER')
    await userEvent.click(canvas.getByRole('button', { name: 'Play as Kees (coach)' }))
    await expect(args.onPlay).toHaveBeenCalledWith('ADMIN')
  },
}

export const Shells: Story = {
  render: (args) => (
    <Stack
      items={{
        Pending: <DemoLoginView {...args} isPending />,
        Error: <DemoLoginView {...args} isError />,
      }}
    />
  ),
  play: async ({ canvas }) => {
    await expect(canvas.getAllByRole('button', { name: 'Play as Sanne (player)' })[0]).toBeDisabled()
    await expect(canvas.getAllByRole('button', { name: 'Play as Kees (coach)' })[0]).toBeDisabled()
    await expect(canvas.getByRole('alert')).toHaveTextContent('Signing in failed. Please try again.')
  },
}
