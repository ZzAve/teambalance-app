import type { ReactNode } from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, within } from 'storybook/test'
import { Stack } from '@shared/testing/stack'
import { RoleBreakdown } from './RoleBreakdown'

const VARIANTS = {
  populated: {
    breakdown: [
      { role: 'Setter', attending: 2 },
      { role: 'Outside Hitter', attending: 3 },
      { role: 'Libero', attending: 1 },
    ],
  },
  empty: { breakdown: [] },
  withUnassigned: {
    breakdown: [
      { role: 'Setter', attending: 2 },
      { role: 'Libero', attending: 1 },
      { role: 'Unassigned', attending: 3 },
    ],
  },
}

const meta = {
  title: 'entities/event/RoleBreakdown',
  component: RoleBreakdown,
} satisfies Meta<typeof RoleBreakdown>

export default meta

type Story = StoryObj<typeof meta>

export const Gallery: Story = {
  args: VARIANTS.populated,
  render: () => (
    <Stack
      columns="grid-cols-1"
      items={Object.fromEntries(
        Object.entries(VARIANTS).map(([name, props]): [string, ReactNode] => [
          name,
          <div data-testid={`variant-${name}`}>
            <RoleBreakdown {...props} />
          </div>,
        ]),
      )}
    />
  ),
  play: async ({ canvas }) => {
    const variant = (name: keyof typeof VARIANTS) => within(canvas.getByTestId(`variant-${name}`))

    await expect(variant('populated').getByText('2 Setter')).toBeInTheDocument()
    await expect(variant('populated').getByText('3 Outside Hitter')).toBeInTheDocument()
    await expect(variant('populated').getByText('1 Libero')).toBeInTheDocument()

    await expect(canvas.getByTestId('variant-empty')).toBeEmptyDOMElement()

    await expect(variant('withUnassigned').getByText('2 Setter')).toBeInTheDocument()
    await expect(variant('withUnassigned').getByText('3 Unassigned')).toBeInTheDocument()
  },
}
