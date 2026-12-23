import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, within } from 'storybook/test'
import { withRouter } from '@shared/testing/router-decorator'
import { Stack } from '@shared/testing/stack'
import { makeAttendee, makeEvent, makeRoster } from '@shared/testing/event-fixtures'
import { Button } from '@shared/ui/button'
import { EventListView } from './EventListView'

const onCreate = fn()

const NOW = new Date(2026, 7, 10, 9, 0) // Monday 10 August 2026, 09:00 local
const on = (day: number) => new Date(2026, 7, day, 20, 0).toISOString()

const meta = {
  title: 'entities/event/EventListView',
  component: EventListView,
  decorators: [withRouter],
  args: { now: NOW, events: [], onRetry: fn() },
} satisfies Meta<typeof EventListView>

export default meta

type Story = StoryObj<typeof meta>

export const Data: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
  args: {
    events: [
      makeEvent({ id: 'evt-1', title: 'League Match', startTime: on(11) }),
      makeEvent({ id: 'evt-2', title: 'Training', startTime: on(13) }),
      makeEvent({ id: 'evt-3', title: 'Regio-toernooi', startTime: on(29) }),
    ],
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText('League Match')).toBeInTheDocument()
    await expect(canvas.getByText('Training')).toBeInTheDocument()
    await expect(canvas.getByText('Regio-toernooi')).toBeInTheDocument()
    await expect(canvas.queryByText('This Week')).not.toBeInTheDocument()
    await expect(canvas.queryByText('Later')).not.toBeInTheDocument()
  },
}

export const Shells: Story = {
  render: (args) => (
    <Stack
      items={{
        Loading: <EventListView {...args} events={[]} isLoading />,
        Error: <EventListView {...args} events={[]} error={new Error('boom')} />,
        Empty: <EventListView {...args} events={[]} />,
        'Nothing planned, member': (
          <EventListView {...args} events={[]} emptyHint="When an admin plans a training or match, it shows up here and you can say if you're going." />
        ),
        'Nothing planned, admin': (
          <EventListView {...args} events={[]} emptyAction={<Button onClick={() => onCreate('first')}>Create the first event</Button>} />
        ),
        'Filtered to nothing': (
          <EventListView {...args} events={[]} emptyMessage="No events for this type." />
        ),
        'Data despite background error': (
          <EventListView
            {...args}
            error={new Error('refetch failed')}
            events={[makeEvent({ id: 'evt-1', title: 'League Match', startTime: on(11) })]}
          />
        ),
        Attribution: (
          <EventListView
            {...args}
            currentUserId="u-me"
            events={[
              makeEvent({
                id: 'evt-1',
                title: 'League Match',
                startTime: on(11),
                myState: 'ABSENT',
                attendances: [
                  makeAttendee('u-me', 'Me', 'Unassigned', { state: 'ABSENT', changedBy: 'u-tim' }),
                  makeAttendee('u-tim', 'Tim de Vries', 'Unassigned', { changedBy: 'u-tim' }),
                ],
              }),
              makeEvent({
                id: 'evt-2',
                title: 'Training',
                startTime: on(13),
                myState: 'ATTENDING',
                attendances: [makeAttendee('u-me', 'Me', 'Unassigned', { changedBy: 'u-me' })],
              }),
            ]}
          />
        ),
        'Write in flight': (
          <EventListView
            {...args}
            pendingEventIds={['evt-1']}
            events={[
              makeEvent({ id: 'evt-1', title: 'League Match', startTime: on(11), roster: makeRoster() }),
              makeEvent({ id: 'evt-2', title: 'Training', startTime: on(13), roster: makeRoster() }),
            ]}
          />
        ),
      }}
    />
  ),
  play: async ({ canvas, args, userEvent }) => {
    const region = (name: string) => within(canvas.getByRole('region', { name }))

    await expect(region('Loading').getByRole('status', { name: /loading events/i })).toBeInTheDocument()

    await expect(region('Error').getByText(/couldn't load events/i)).toBeInTheDocument()
    await userEvent.click(region('Error').getByRole('button', { name: 'Retry' }))
    await expect(args.onRetry).toHaveBeenCalled()

    await expect(region('Empty').getByText('No upcoming events.')).toBeInTheDocument()
    await expect(region('Nothing planned, member').getByText(/shows up here/)).toBeInTheDocument()
    await userEvent.click(region('Nothing planned, admin').getByRole('button', { name: 'Create the first event' }))
    await expect(onCreate).toHaveBeenCalledWith('first')

    await expect(region('Filtered to nothing').getByText('No events for this type.')).toBeInTheDocument()

    await expect(region('Data despite background error').getByText('League Match')).toBeInTheDocument()
    await expect(
      region('Data despite background error').queryByText(/couldn't load events/i),
    ).not.toBeInTheDocument()

    await expect(region('Attribution').getByText("Tim de Vries said you're out")).toBeInTheDocument()
    await expect(region('Attribution').getByText("You're in")).toBeInTheDocument()
    const marked = [...canvas.getByRole('region', { name: 'Attribution' }).querySelectorAll('[data-event-card]')]
    await expect(marked.map((card) => card.hasAttribute('data-set-by-teammate'))).toEqual([true, false])

    const busy = (name: string) => within(canvas.getByRole('region', { name })).getAllByText(/./, { selector: '[aria-busy]' })
    await expect(busy('Write in flight').map((el) => el.getAttribute('aria-busy'))).toEqual(['true', 'false'])
  },
}

export const Interactions: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
  args: {
    onRespond: fn(),
    events: [
      makeEvent({ id: 'evt-1', title: 'League Match', startTime: on(11) }),
      makeEvent({ id: 'evt-2', title: 'Training', startTime: on(13) }),
    ],
  },
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(canvas.getAllByRole('button', { name: /Change your answer/ })[1])
    await userEvent.click(canvas.getByRole('button', { name: /^Going$/ }))
    await expect(args.onRespond).toHaveBeenCalledWith('evt-2', 'ATTENDING')
  },
}
