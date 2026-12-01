import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, within } from 'storybook/test'
import { Stack } from '@shared/testing/stack'
import { buildCalendarPreview } from '../model/recurrence'
import { MonthCalendarPreview } from './MonthCalendarPreview'

const SEASON = { start: '2026-09-01', end: '2027-05-31' }

const meta = {
  title: 'features/create-recurring-events/MonthCalendarPreview',
  component: MonthCalendarPreview,
  args: { accentColor: '#225C9C' },
} satisfies Meta<typeof MonthCalendarPreview>

export default meta

type Story = StoryObj<typeof meta>

export const Gallery: Story = {
  // Unused by render below — every Stack item supplies its own `preview` — but required to satisfy
  // the story's prop contract (`preview` is required on MonthCalendarPreview).
  args: {
    preview: buildCalendarPreview(
      { frequency: 'WEEKLY', weekdays: ['TUESDAY'], startDate: '2026-09-01', endDate: '2026-09-30' },
      SEASON,
    ),
  },
  render: (args) => (
    <Stack
      items={{
        'In season': (
          <MonthCalendarPreview
            {...args}
            preview={buildCalendarPreview(
              { frequency: 'WEEKLY', weekdays: ['TUESDAY', 'THURSDAY'], startDate: '2026-09-01', endDate: '2026-10-31' },
              SEASON,
            )}
          />
        ),
        'Out of season': (
          <MonthCalendarPreview
            {...args}
            preview={buildCalendarPreview(
              { frequency: 'WEEKLY', weekdays: ['TUESDAY'], startDate: '2026-09-01', endDate: '2026-09-30' },
              { start: '2026-09-01', end: '2026-09-05' },
            )}
          />
        ),
        'Over cap': (
          <MonthCalendarPreview
            {...args}
            preview={buildCalendarPreview(
              {
                frequency: 'WEEKLY',
                weekdays: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'],
                startDate: '2026-01-01',
                endDate: '2027-12-31',
              },
              undefined,
            )}
          />
        ),
        Empty: (
          <MonthCalendarPreview
            {...args}
            preview={buildCalendarPreview(
              { frequency: 'WEEKLY', weekdays: [], startDate: '2026-09-01', endDate: '2026-09-30' },
              SEASON,
            )}
          />
        ),
      }}
    />
  ),
  play: async ({ canvas }) => {
    const region = (name: string) => within(canvas.getByRole('region', { name }))

    await expect(region('In season').getByTestId('occurrence-count')).toBeInTheDocument()
    await expect(region('In season').queryByText(/outside the season/i)).not.toBeInTheDocument()

    await expect(region('Out of season').getByText(/outside the season/i)).toBeInTheDocument()

    await expect(region('Over cap').getByText(/over 200 events/i)).toBeInTheDocument()

    await expect(region('Empty').getByText(/No dates yet/i)).toBeInTheDocument()
  },
}
