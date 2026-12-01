import type { ReactNode } from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect } from 'storybook/test'
import { Stack } from '@shared/testing/stack'
import { EventTypeIcon } from './EventTypeIcon'

const VARIANTS = {
  training: { type: { id: 'et-1', name: 'Training', color: '#22c55e' } },
  match: { type: { id: 'et-2', name: 'Match', color: '#3b82f6' } },
  tournament: { type: { id: 'et-3', name: 'Tournament', color: '#f59e0b' } },
  social: { type: { id: 'et-4', name: 'Social', color: '#ec4899' } },
  unknown: { type: { id: 'et-5', name: 'Beach Cleanup', color: undefined } },
  small: { type: { id: 'et-1', name: 'Training', color: '#22c55e' }, size: 'sm' as const },
}

const meta = {
  title: 'entities/event/EventTypeIcon',
  component: EventTypeIcon,
} satisfies Meta<typeof EventTypeIcon>

export default meta

type Story = StoryObj<typeof meta>

export const Gallery: Story = {
  args: VARIANTS.training,
  render: () => (
    <Stack
      columns="grid-cols-3"
      items={Object.fromEntries(
        Object.entries(VARIANTS).map(([name, props]): [string, ReactNode] => [
          name,
          <div data-testid={`variant-${name}`}>
            <EventTypeIcon {...props} />
          </div>,
        ]),
      )}
    />
  ),
  play: async ({ canvas }) => {
    const variant = (name: keyof typeof VARIANTS) => canvas.getByTestId(`variant-${name}`)
    await expect(variant('training').querySelector('.lucide-dumbbell')).toBeInTheDocument()
    await expect(variant('match').querySelector('.lucide-swords')).toBeInTheDocument()
    await expect(variant('tournament').querySelector('.lucide-trophy')).toBeInTheDocument()
    await expect(variant('social').querySelector('.lucide-party-popper')).toBeInTheDocument()
    await expect(variant('unknown').querySelector('.lucide-calendar')).toBeInTheDocument()
    await expect(variant('small').querySelector('.h-9')).toBeInTheDocument()
    await expect(variant('small').querySelector('.h-11')).not.toBeInTheDocument()
  },
}
