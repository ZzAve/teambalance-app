import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect } from 'storybook/test'
import { EventDetailSkeleton } from './EventDetailSkeleton'

const meta = {
  title: 'entities/event/EventDetailSkeleton',
  component: EventDetailSkeleton,
} satisfies Meta<typeof EventDetailSkeleton>

export default meta

type Story = StoryObj<typeof meta>

export const Default: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('status', { name: /loading event/i })).toBeInTheDocument()
  },
}
