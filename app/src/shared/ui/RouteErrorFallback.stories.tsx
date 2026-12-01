import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, within } from 'storybook/test'
import { Stack } from '@shared/testing/stack'
import { RouteErrorFallback } from './RouteErrorFallback'

const meta = {
  title: 'shared/ui/RouteErrorFallback',
  component: RouteErrorFallback,
  args: { onRetry: fn(), onLogout: fn() },
} satisfies Meta<typeof RouteErrorFallback>

export default meta

type Story = StoryObj<typeof meta>

export const Gallery: Story = {
  render: (args) => (
    <Stack
      items={{
        Default: <RouteErrorFallback {...args} />,
        LoggedOut: <RouteErrorFallback {...args} onLogout={undefined} />,
      }}
    />
  ),
  play: async ({ canvas }) => {
    const region = (name: string) => within(canvas.getByRole('region', { name }))

    await expect(region('Default').getByText("Couldn't load this page")).toBeInTheDocument()

    await expect(region('LoggedOut').getByRole('button', { name: /retry/i })).toBeInTheDocument()
    await expect(region('LoggedOut').queryByRole('button', { name: 'Log out' })).not.toBeInTheDocument()
  },
}

export const Interactions: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(canvas.getByRole('button', { name: /retry/i }))
    await expect(args.onRetry).toHaveBeenCalled()
    await userEvent.click(canvas.getByRole('button', { name: 'Log out' }))
    await expect(args.onLogout).toHaveBeenCalled()
  },
}
