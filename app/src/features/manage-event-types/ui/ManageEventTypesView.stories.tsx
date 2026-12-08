import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, within } from 'storybook/test'
import type { EventTypeItem } from '@shared/api/event-types'
import type { Position } from '@shared/api/positions'
import { Stack } from '@shared/testing/stack'
import { makeEventType, ROSTER_OFF } from '@shared/testing/event-fixtures'
import { ManageEventTypesView } from './ManageEventTypesView'

const POSITIONS: Position[] = [
  { id: 'p1', label: 'Setter', kind: 'PLAYING' },
  { id: 'p2', label: 'Libero', kind: 'PLAYING' },
]

const TYPES: EventTypeItem[] = [
  makeEventType({
    id: 'et-1',
    name: 'Match',
    color: '#225C9C',
    rosterDefault: {
      trackRoster: true,
      totalTarget: 12,
      positionTargets: [{ positionId: 'p1', count: 2 }],
    },
  }),
  makeEventType({ id: 'et-2', name: 'Training', color: '#249E6C', rosterDefault: ROSTER_OFF }),
]

const WITH_ARCHIVED: EventTypeItem[] = [
  ...TYPES,
  makeEventType({ id: 'et-3', name: 'Old Social', archived: true, rosterDefault: ROSTER_OFF }),
]

const meta = {
  title: 'features/manage-event-types/ManageEventTypesView',
  component: ManageEventTypesView,
  args: {
    eventTypes: TYPES,
    positions: POSITIONS,
    onCreate: fn(),
    onRetry: fn(),
    onUpdate: fn(),
    onArchive: fn(),
    onUnarchive: fn(),
  },
} satisfies Meta<typeof ManageEventTypesView>

export default meta

type Story = StoryObj<typeof meta>

export const Data: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByText('Match')).toBeInTheDocument()
    await expect(canvas.getByText('2 Setter · 12 total')).toBeInTheDocument()
    await expect(canvas.getByText('No roster')).toBeInTheDocument()
    await expect(canvas.getAllByLabelText(/^Actions for /)).toHaveLength(2)
  },
}

export const Shells: Story = {
  render: (args) => (
    <Stack
      items={{
        Loading: <ManageEventTypesView {...args} isLoading />,
        Error: <ManageEventTypesView {...args} isError />,
        Empty: <ManageEventTypesView {...args} eventTypes={[]} />,
        'With archived types': <ManageEventTypesView {...args} eventTypes={WITH_ARCHIVED} />,
        'Name taken': <ManageEventTypesView {...args} errorCode="EVENT_TYPE_NAME_TAKEN" />,
        'Not allowed': <ManageEventTypesView {...args} errorCode="FORBIDDEN" />,
        'Last type refused': <ManageEventTypesView {...args} errorCode="LAST_EVENT_TYPE" />,
      }}
    />
  ),
  play: async ({ canvas, args, userEvent }) => {
    const region = (name: string) => within(canvas.getByRole('region', { name }))

    await expect(region('Loading').getByText('Loading…')).toBeInTheDocument()
    await expect(
      region('Loading').queryByRole('button', { name: 'Add event type' }),
    ).not.toBeInTheDocument()

    await expect(
      region('Error').getByText("Couldn't load event types. Please try again."),
    ).toBeInTheDocument()
    await userEvent.click(region('Error').getByRole('button', { name: 'Retry' }))
    await expect(args.onRetry).toHaveBeenCalled()

    await expect(region('Empty').getByText('No event types yet. Add one below.')).toBeInTheDocument()

    await expect(region('With archived types').getByText('Archived')).toBeInTheDocument()
    await expect(
      region('With archived types').queryByLabelText('Actions for Old Social'),
    ).not.toBeInTheDocument()

    await expect(
      region('Name taken').getByText('That event type already exists.'),
    ).toBeInTheDocument()
    await expect(
      region('Not allowed').getByText('You are not allowed to make this change.'),
    ).toBeInTheDocument()
    await expect(
      region('Last type refused').getByText('A team must keep at least one active event type.'),
    ).toBeInTheDocument()
  },
}

// The archive dialog is the one screen that has to answer "will this delete my events?", and it
// leads with the migration offer rather than burying it. The Interactions play below confirms it
// twice (with and without migration), so the dialog is gone before Chromatic shoots — this one opens
// it (via the row's ⋯ menu) and stops, so that wording carries a baseline (ADR-0035 §2).
export const ArchiveDialogOpen: Story = {
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(canvas.getByLabelText('Actions for Match'))
    const portal = within(document.body)
    const archiveItem = await portal.findByRole('menuitem', { name: 'Archive…' })
    await expect(archiveItem).not.toHaveAttribute('data-tone', 'destructive')
    await userEvent.click(archiveItem)
    await expect(await portal.findByText('Archive "Match"?')).toBeInTheDocument()
    await expect(portal.getByText(/no event is deleted/i)).toBeInTheDocument()
    await expect(portal.getByLabelText(/Move its events/)).toBeInTheDocument()
    await expect(args.onArchive).not.toHaveBeenCalled()
  },
}

// Three instances because the create flow needs an empty list to create into and restoring needs an
// archived type, while the rest edit and archive types already on the list.
export const Interactions: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
  render: (args) => (
    <Stack
      items={{
        List: <ManageEventTypesView {...args} />,
        Empty: <ManageEventTypesView {...args} eventTypes={[]} />,
        Archived: <ManageEventTypesView {...args} eventTypes={WITH_ARCHIVED} />,
      }}
    />
  ),
  play: async ({ canvas, userEvent, args }) => {
    const region = (name: string) => within(canvas.getByRole('region', { name }))
    const portal = within(document.body)

    await userEvent.click(region('Empty').getByRole('button', { name: 'Add event type' }))
    await userEvent.type(region('Empty').getByLabelText('Event type name'), 'Tournament')
    await userEvent.click(region('Empty').getByRole('button', { name: 'Save' }))
    await expect(args.onCreate).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Tournament', rosterDefault: ROSTER_OFF }),
    )
    await expect(region('Empty').queryByLabelText('Event type name')).not.toBeInTheDocument()

    await userEvent.click(region('List').getByLabelText('Actions for Training'))
    await userEvent.click(await portal.findByRole('menuitem', { name: 'Edit' }))
    await expect(region('List').queryByLabelText('People needed in total')).not.toBeInTheDocument()
    await userEvent.click(region('List').getByRole('switch', { name: 'Track roster' }))
    await userEvent.type(region('List').getByLabelText(/People needed in total/), '10')
    await userEvent.click(region('List').getByRole('button', { name: 'Save' }))
    await expect(args.onUpdate).toHaveBeenCalledWith(
      'et-2',
      expect.objectContaining({
        name: 'Training',
        rosterDefault: expect.objectContaining({ trackRoster: true, totalTarget: 10 }),
      }),
    )

    await userEvent.click(region('List').getByLabelText('Actions for Match'))
    await userEvent.click(await portal.findByRole('menuitem', { name: 'Edit' }))
    const setter = region('List').getByLabelText('Setter')
    await userEvent.clear(setter)
    await userEvent.type(setter, '0')
    await userEvent.click(region('List').getByRole('button', { name: 'Save' }))
    await expect(args.onUpdate).toHaveBeenCalledWith(
      'et-1',
      expect.objectContaining({
        rosterDefault: expect.objectContaining({ positionTargets: [] }),
      }),
    )

    await userEvent.click(region('List').getByLabelText('Actions for Match'))
    await userEvent.click(await portal.findByRole('menuitem', { name: 'Archive…' }))
    await expect(await portal.findByText('Archive "Match"?')).toBeInTheDocument()
    await expect(portal.getByText(/no event is deleted/i)).toBeInTheDocument()
    await userEvent.selectOptions(portal.getByLabelText(/Move its events/), 'et-2')
    await userEvent.click(portal.getByRole('button', { name: 'Archive' }))
    await expect(args.onArchive).toHaveBeenCalledWith('et-1', 'et-2')

    await userEvent.click(region('List').getByLabelText('Actions for Match'))
    await userEvent.click(await portal.findByRole('menuitem', { name: 'Archive…' }))
    await userEvent.click(await portal.findByRole('button', { name: 'Archive' }))
    await expect(args.onArchive).toHaveBeenCalledWith('et-1', undefined)

    await userEvent.click(region('Archived').getByRole('button', { name: 'Restore Old Social' }))
    await expect(args.onUnarchive).toHaveBeenCalledWith('et-3')
  },
}
