import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, within } from 'storybook/test'
import { Stack } from '@shared/testing/stack'
import { LoadingRows } from './LoadingRows'

const meta = {
  title: 'shared/ui/LoadingRows',
  component: LoadingRows,
} satisfies Meta<typeof LoadingRows>

export default meta

type Story = StoryObj<typeof meta>

export const Gallery: Story = {
  render: () => (
    <Stack
      items={{
        Rows: <LoadingRows />,
        Faces: <LoadingRows shape="faces" count={8} label="Loading members" />,
      }}
    />
  ),
  play: async ({ canvas }) => {
    const region = (name: string) => within(canvas.getByRole('region', { name }))
    await expect(region('Rows').getByRole('status')).toHaveAttribute('aria-busy', 'true')
    await expect(region('Rows').getByRole('status')).toHaveTextContent('Loading…')
    await expect(region('Faces').getByRole('status')).toHaveTextContent('Loading members')
  },
}
