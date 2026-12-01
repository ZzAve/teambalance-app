import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, within } from 'storybook/test'
import { Sheet } from '@shared/ui/sheet'
import type { EventTypeItem } from '@shared/api/event-types'
import { makeEventType } from '@shared/testing/event-fixtures'
import { Stack } from '@shared/testing/stack'
import { CreateEventSheetView } from './CreateEventSheetView'

// SheetTitle/SheetDescription are Radix Dialog primitives, so the stories mount the View under a
// controlled <Sheet open> to give them their context — no portal, no network.
//
// Sheet content, not shown by any page composite, so unlike this file's siblings both stories keep
// their snapshot (ADR-0032 §1).
const EVENT_TYPES: EventTypeItem[] = [
  makeEventType({ id: 'et-1', name: 'Training', color: '#22c55e' }),
  makeEventType({ id: 'et-2', name: 'Match', color: '#3b82f6' }),
]

const meta = {
  title: 'widgets/create-event/CreateEventSheetView',
  component: CreateEventSheetView,
  args: {
    eventTypes: EVENT_TYPES,
    today: '2026-09-01',
    onBack: fn(),
    onChooseSingle: fn(),
    onChooseRecurring: fn(),
    onSubmitSingle: fn(),
    onSubmitRecurring: fn(),
  },
  decorators: [(Story) => <Sheet open>{Story()}</Sheet>],
} satisfies Meta<typeof CreateEventSheetView>

export default meta

type Story = StoryObj<typeof meta>

export const Data: Story = {
  args: { mode: 'chooser' },
  play: async ({ canvas, userEvent, args }) => {
    await expect(canvas.getByText('Create event')).toBeInTheDocument()
    await expect(canvas.getByText('Choose how you want to add events')).toBeInTheDocument()
    await expect(canvas.queryByRole('button', { name: 'Back to event type' })).not.toBeInTheDocument()
    await userEvent.click(canvas.getByText('Single event'))
    await expect(args.onChooseSingle).toHaveBeenCalled()
    await userEvent.click(canvas.getByText('Recurring series'))
    await expect(args.onChooseRecurring).toHaveBeenCalled()
  },
}

export const Shells: Story = {
  // `mode` has no default; a top-level value lets `render` build its own instances without
  // TypeScript flagging the required prop as missing.
  args: { mode: 'single' },
  render: (args) => (
    <Stack
      items={{
        'Single form': <CreateEventSheetView {...args} mode="single" />,
        'Single error': (
          <CreateEventSheetView
            {...args}
            mode="single"
            singleError="Could not create the event. Please try again."
          />
        ),
        Recurring: <CreateEventSheetView {...args} mode="recurring" />,
      }}
    />
  ),
  play: async ({ canvas, userEvent, args }) => {
    const region = (name: string) => within(canvas.getByRole('region', { name }))

    await expect(region('Single form').getByText('New event')).toBeInTheDocument()
    await expect(region('Single form').getByRole('button', { name: 'Create Event' })).toBeInTheDocument()
    await userEvent.click(region('Single form').getByRole('button', { name: 'Back to event type' }))
    await expect(args.onBack).toHaveBeenCalledTimes(1)

    await expect(
      region('Single error').getByText('Could not create the event. Please try again.'),
    ).toBeInTheDocument()

    await expect(region('Recurring').getByText('New recurring series')).toBeInTheDocument()
    await expect(region('Recurring').getByText('What are you scheduling?')).toBeInTheDocument()
    await userEvent.click(region('Recurring').getByRole('button', { name: 'Back to event type' }))
    await expect(args.onBack).toHaveBeenCalledTimes(2)
  },
}
