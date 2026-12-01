import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, within } from 'storybook/test'
import { withRouter } from '@shared/testing/router-decorator'
import { makeEvent } from '@shared/testing/event-fixtures'
import { Stack } from '@shared/testing/stack'
import { buildSeriesPeek } from '../lib/series-peek'
import { SeriesPeek } from './SeriesPeek'

const meta = {
  title: 'entities/event/SeriesPeek',
  component: SeriesPeek,
  decorators: [withRouter],
} satisfies Meta<typeof SeriesPeek>

export default meta

type Story = StoryObj<typeof meta>

const series = ['a', 'b', 'c', 'd', 'e'].map((id, i) =>
  makeEvent({ id, recurringGroup: 'g1', startTime: `2026-09-0${i + 1}T18:30:00Z` }),
)

const LONG = buildSeriesPeek(series, 'c')!
const CURRENT_IN_HEAD = buildSeriesPeek(series, 'a')!
const SHORT = buildSeriesPeek(series.slice(0, 3), 'b')!

export const Gallery: Story = {
  args: { peek: LONG },
  render: () => (
    <Stack
      items={{
        'Long series': <SeriesPeek peek={LONG} />,
        'Current in head': <SeriesPeek peek={CURRENT_IN_HEAD} />,
        'Short series': <SeriesPeek peek={SHORT} />,
      }}
    />
  ),
  play: async ({ canvas, userEvent }) => {
    const region = (name: string) => within(canvas.getByRole('region', { name }))

    await expect(region('Long series').getByText('Part of a series')).toBeInTheDocument()
    await expect(region('Long series').getByText('Occurrence 3 of 5')).toBeInTheDocument()
    await expect(region('Long series').queryByText(/\+1 more/)).not.toBeInTheDocument()
    await expect(region('Long series').getByRole('button')).toHaveAttribute('aria-expanded', 'false')

    await expect(region('Current in head').getByText('Occurrence 1 of 5')).toBeInTheDocument()

    await expect(region('Short series').getByText('Occurrence 2 of 3')).toBeInTheDocument()

    await userEvent.click(region('Current in head').getByRole('button'))
    await expect(region('Current in head').getByRole('button')).toHaveAttribute('aria-expanded', 'true')
    await expect(region('Current in head').getByText('This one')).toBeInTheDocument()
    await expect(region('Current in head').getByText(/\+1 more/)).toBeInTheDocument()
  },
}

export const Interactions: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
  args: { peek: LONG },
  render: () => (
    <Stack
      items={{
        'Long series': <SeriesPeek peek={LONG} />,
        'Current in head': <SeriesPeek peek={CURRENT_IN_HEAD} />,
        'Short series': <SeriesPeek peek={SHORT} />,
      }}
    />
  ),
  play: async ({ canvas, userEvent }) => {
    const region = (name: string) => within(canvas.getByRole('region', { name }))

    await userEvent.click(region('Long series').getByRole('button'))
    await expect(region('Long series').getByRole('button')).toHaveAttribute('aria-expanded', 'true')
    await expect(region('Long series').getByText(/\+1 more/)).toBeInTheDocument()

    await userEvent.click(region('Current in head').getByRole('button'))
    await expect(region('Current in head').getByText('This one')).toBeInTheDocument()

    await userEvent.click(region('Short series').getByRole('button'))
    await expect(region('Short series').queryByText(/more/)).not.toBeInTheDocument()
  },
}
