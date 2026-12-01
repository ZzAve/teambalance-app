import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, within } from 'storybook/test'
import { Stack } from '@shared/testing/stack'
import { ActAsBannerView } from './ActAsBannerView'

const meta = {
  title: 'features/act-as/ActAsBannerView',
  component: ActAsBannerView,
  args: { teamName: 'Tovo Dames 5', onExit: fn() },
} satisfies Meta<typeof ActAsBannerView>

export default meta

type Story = StoryObj<typeof meta>

export const Data: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('status', { name: 'Acting as the platform' })).toHaveTextContent('Tovo Dames 5')
    await expect(canvas.getByRole('button', { name: 'Exit' })).toBeEnabled()
  },
}

export const Shells: Story = {
  render: (args) => (
    <Stack
      items={{
        Exiting: <ActAsBannerView {...args} isExiting />,
        'Not acting as': <ActAsBannerView {...args} teamName={null} />,
      }}
    />
  ),
  play: async ({ canvas }) => {
    const region = (name: string) => within(canvas.getByRole('region', { name }))

    await expect(region('Exiting').getByRole('button', { name: 'Exit' })).toBeDisabled()

    await expect(region('Not acting as').queryByRole('status')).not.toBeInTheDocument()
    await expect(region('Not acting as').queryByRole('button', { name: 'Exit' })).not.toBeInTheDocument()
  },
}

export const Interactions: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Exit' }))
    await expect(args.onExit).toHaveBeenCalled()
  },
}
