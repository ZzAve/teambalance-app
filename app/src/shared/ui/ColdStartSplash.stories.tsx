import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, within } from 'storybook/test'
import { Stack } from '@shared/testing/stack'
import { ColdStartSplash } from './ColdStartSplash'

const meta = {
  title: 'shared/ColdStartSplash',
  component: ColdStartSplash,
} satisfies Meta<typeof ColdStartSplash>

export default meta

type Story = StoryObj<typeof meta>

export const Gallery: Story = {
  render: () => (
    <Stack
      items={{
        Brand: <ColdStartSplash elapsedMs={0} />,
        Waking: <ColdStartSplash elapsedMs={3_000} />,
        WakingLater: <ColdStartSplash elapsedMs={7_000} />,
        Warming: <ColdStartSplash elapsedMs={12_000} />,
        WarmingLastStep: <ColdStartSplash elapsedMs={20_000} />,
      }}
    />
  ),
  play: async ({ canvas }) => {
    const region = (name: string) => within(canvas.getByRole('region', { name }))

    await expect(region('Brand').getByText('Team')).toBeInTheDocument()
    await expect(region('Brand').queryByText(/rounding up the team/i)).not.toBeInTheDocument()
    await expect(region('Brand').queryByText(/waking the server/i)).not.toBeInTheDocument()

    await expect(region('Waking').getByText(/rounding up the team/i)).toBeInTheDocument()

    await expect(region('WakingLater').getByText(/almost there/i)).toBeInTheDocument()

    await expect(region('Warming').getByText('Waking the server')).toBeInTheDocument()
    await expect(region('Warming').getByText(/connecting/i)).toBeInTheDocument()
    await expect(region('Warming').getByText('Loading your team')).toBeInTheDocument()
    await expect(region('Warming').getByText(/warming up the court/i)).toBeInTheDocument()

    await expect(region('WarmingLastStep').getByText('Loading your team…')).toBeInTheDocument()
    await expect(region('WarmingLastStep').getByText('Waking the server')).toBeInTheDocument()
    await expect(region('WarmingLastStep').getByText('Connecting')).toBeInTheDocument()
  },
}
