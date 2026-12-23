import type { Meta, StoryObj } from '@storybook/react-vite'
import { Pencil, Trash2 } from 'lucide-react'
import { expect, fn, waitFor, within } from 'storybook/test'
import type { EventDetail } from '@shared/api/events'
import { Button } from '@shared/ui/button'
import { makeAttendee, makeEvent, makeRoster, makeSubstitute, NO_ROSTER } from '@shared/testing/event-fixtures'
import { Stack } from '@shared/testing/stack'
import { appColumn } from '@shared/testing/app-column-decorator'
import { withRouter } from '@shared/testing/router-decorator'
import { HISTORY } from '@shared/testing/history-fixtures'
import { AttendanceHistoryView } from '@entities/event/ui/AttendanceHistoryView'
import { buildSeriesPeek } from '@entities/event/lib/series-peek'
import { appShell, SHELL_ROUTES } from '../../../../storybook-support/app-shell-decorator'
import { dutchMode, pageModes } from '../../../../.storybook/modes'
import { EventDetailView } from './EventDetailView'

const TEAM = [
  makeAttendee('u-me', 'Julius', 'Setter'),
  makeAttendee('u-2', 'Sanne', 'Setter'),
  makeAttendee('u-3', 'Lars', 'Libero'),
  makeAttendee('u-4', 'Sofia', 'Middle', { state: 'MAYBE' }),
  makeAttendee('u-5', 'Tim', 'Middle', { state: 'ABSENT' }),
  makeAttendee('u-6', 'Noor', 'Unassigned', { state: 'NOT_RESPONDED' }),
]

const SERIES = 'rg-1'
const on = (day: number) => new Date(2026, 7, day, 20, 0).toISOString()
const SIBLINGS = [
  makeEvent({ id: 'evt-1', recurringGroup: SERIES, startTime: on(5) }),
  makeEvent({ id: 'evt-2', recurringGroup: SERIES, startTime: on(12) }),
  makeEvent({ id: 'evt-3', recurringGroup: SERIES, startTime: on(19) }),
  makeEvent({ id: 'evt-4', recurringGroup: SERIES, startTime: on(26) }),
]

const EVENT: EventDetail = makeEvent({
  id: 'evt-2',
  eventType: { id: 'et-1', name: 'Training', color: '#249E6C' },
  title: 'Training — Court 2',
  description: 'Serve-receive drills first, then six-on-six. Bring both kits.',
  startTime: on(12),
  endTime: new Date(2026, 7, 12, 22, 0).toISOString(),
  location: 'Sporthal De Toekomst',
  references: [
    { title: 'Nevobo', url: 'https://api.nevobo.nl/permalink/wedstrijd/2018133' },
    { title: 'Match form', url: 'https://dwf.volleybal.nl/match/42' },
  ],
  recurringGroup: SERIES,
  attendances: TEAM,
  substitutes: [
    makeSubstitute('sub-1', 'Jan de Vries', { position: { id: 'pos-libero', label: 'Libero' }, changedBy: 'u-2' }),
    makeSubstitute('sub-2', 'Mila Jansen', { state: 'MAYBE' }),
  ],
  myState: 'ATTENDING',
  roster: makeRoster({ substituteAttending: 1 }),
})

const SOCIAL: EventDetail = makeEvent({
  id: 'evt-social',
  eventType: { id: 'et-3', name: 'Social', color: '#D9A23B' },
  title: 'Season kick-off drinks',
  startTime: on(22),
  endTime: new Date(2026, 7, 22, 23, 0).toISOString(),
  location: 'Café De Zon',
  attendances: TEAM,
  myState: 'ABSENT',
  attendanceSummary: {
    attending: 3,
    maybe: 1,
    absent: 1,
    notResponded: 1,
    roleBreakdown: [
      { role: 'Setter', attending: 2 },
      { role: 'Libero', attending: 1 },
    ],
  },
  roster: { ...NO_ROSTER, totalAttending: 3 },
})

const ADMIN_ACTIONS = (
  <>
    <Button variant="outline" className="flex-1">
      <Pencil size={15} />
      Edit event
    </Button>
    <Button variant="outline" className="flex-1 border-red/30 text-red-ink hover:bg-red/5 hover:text-red-ink">
      <Trash2 size={15} />
      Delete
    </Button>
  </>
)

const shell = appShell('events')

const meta = {
  title: 'pages/event-detail/EventDetailView',
  component: EventDetailView,
  parameters: shell.parameters,
  args: {
    backTo: SHELL_ROUTES.events,
    calendarHref: `${SHELL_ROUTES.events}/calendar`,
    event: EVENT,
    currentUserId: 'u-me',
    myState: 'ATTENDING',
    myAttribution: null,
    seriesPeek: buildSeriesPeek(SIBLINGS, EVENT.id),
    adminActions: ADMIN_ACTIONS,
    myHistory: <AttendanceHistoryView changes={HISTORY} viewerId="u-me" />,
    memberHistory: (userId: string) => <p>history of {userId}</p>,
    onRetry: fn(),
    onToggleMine: fn(),
    onRespond: fn(),
    onSetSubstituteState: fn(),
    onTakeOffSubstitute: fn(),
    onCallInSubstitutes: fn(),
  },
} satisfies Meta<typeof EventDetailView>

export default meta

type Story = StoryObj<typeof meta>

export const Data: Story = {
  decorators: shell.decorators,
  parameters: { chromatic: { modes: { ...pageModes, ...dutchMode } } },
  play: async ({ canvas, globals }) => {
    if (globals.locale === 'nl') {
      await expect(canvas.getByRole('link', { name: 'Terug naar events' })).toHaveAttribute('href', SHELL_ROUTES.events)
      await expect(canvas.getByText('woensdag 12 augustus 2026')).toBeInTheDocument()
      const mine = within(canvas.getByRole('group', { name: 'Jouw antwoord' }))
      await expect(mine.getByRole('button', { name: 'Aanwezig' })).toHaveAttribute('aria-pressed', 'true')
      return
    }
    await expect(canvas.getByRole('link', { name: 'Back to events' })).toHaveAttribute('href', SHELL_ROUTES.events)
    await expect(canvas.getByRole('heading', { level: 1, name: 'Training — Court 2' })).toBeInTheDocument()
    await expect(canvas.getByRole('link', { name: /Sporthal De Toekomst/ })).toHaveAttribute(
      'href',
      'https://maps.google.com/?q=Sporthal%20De%20Toekomst',
    )
    const mine = within(canvas.getByRole('group', { name: 'Your response' }))
    await expect(mine.getByRole('button', { name: 'Going' })).toHaveAttribute('aria-pressed', 'true')
    await expect(canvas.getByText('Serve-receive drills first, then six-on-six. Bring both kits.')).toBeInTheDocument()
    await expect(canvas.getByRole('link', { name: 'Nevobo' })).toBeInTheDocument()
    await expect(canvas.getByRole('link', { name: 'Match form' })).toBeInTheDocument()
    await expect(canvas.getByRole('link', { name: /Add your team's events to your calendar/ })).toHaveAttribute(
      'href',
      `${SHELL_ROUTES.events}/calendar`,
    )
    for (const name of ['Julius', 'Sanne', 'Lars', 'Sofia', 'Tim', 'Noor']) {
      await expect(canvas.getByText(name)).toBeInTheDocument()
    }
    const coming = within(canvas.getByRole('heading', { name: "Who's coming" }).parentElement!.parentElement!)
    await expect(coming.getByText('Sub')).toBeInTheDocument()
    await expect(coming.getByText('1', { selector: 'dd' })).toBeInTheDocument()
    const block = canvas.getByRole('region', { name: 'Substitutes' })
    await expect(block).toHaveTextContent('1 going · 1 maybe')
    const substitutes = within(block)
    await expect(substitutes.getByText('Jan de Vries')).toBeInTheDocument()
    await expect(substitutes.getByText('Libero · set by Sanne')).toBeInTheDocument()
    await expect(substitutes.getByText('Mila Jansen')).toBeInTheDocument()
    await expect(canvas.getByRole('button', { name: /^Jan de Vries, substitute — Going/ })).toBeInTheDocument()
    await expect(canvas.getByRole('button', { name: /^Mila Jansen, substitute — Maybe/ })).toBeInTheDocument()
    await expect(canvas.getByRole('button', { name: 'Edit event' })).toBeInTheDocument()
    await expect(canvas.getByRole('button', { name: 'Delete' })).toBeInTheDocument()
    await expect(canvas.getByRole('link', { name: 'Events' })).toHaveAttribute('aria-current', 'page')
    await expect(canvas.getByRole('button', { name: 'History' })).toBeInTheDocument()
    await expect(canvas.queryByTestId('history-dot')).not.toBeInTheDocument()
  },
}

// Hosted in the app column rather than the real shell (unlike Data/Interactions): one header and
// one tab bar around a Stack of four pages would frame them as a single page. Data already proves
// the real shell renders this View correctly; this story's job is the four prop shapes, not the
// chrome.
export const Shells: Story = {
  decorators: [...appColumn.decorators, withRouter],
  render: (args) => (
    <Stack
      items={{
        Loading: <EventDetailView {...args} event={null} isLoading />,
        Error: <EventDetailView {...args} event={null} isError />,
        'Not found': <EventDetailView {...args} event={null} />,
        'Member on a social': (
          <EventDetailView
            {...args}
            event={SOCIAL}
            myState="ABSENT"
            myAttribution="Tim de Vries"
            seriesPeek={null}
            adminActions={undefined}
          />
        ),
      }}
    />
  ),
  play: async ({ canvas }) => {
    const region = (name: string) => within(canvas.getByRole('region', { name }))
    await expect(region('Loading').queryByRole('heading', { level: 1 })).not.toBeInTheDocument()
    await expect(region('Error').getByText("Couldn't load this event.")).toBeInTheDocument()
    await expect(region('Error').getByRole('link', { name: 'Back to events' })).toBeInTheDocument()
    await expect(region('Not found').getByText('Event not found.')).toBeInTheDocument()

    const social = region('Member on a social')
    await expect(social.getByRole('heading', { level: 1, name: 'Season kick-off drinks' })).toBeInTheDocument()
    await expect(social.getByText('set by Tim de Vries')).toBeInTheDocument()
    await expect(social.getByRole('button', { name: 'History' })).toHaveAccessibleDescription('set by Tim de Vries')
    await expect(social.getByTestId('history-dot')).toBeInTheDocument()
    await expect(social.queryByRole('button', { name: 'Edit event' })).not.toBeInTheDocument()
    await expect(social.queryByText('Additional info')).not.toBeInTheDocument()
  },
}

export const Interactions: Story = {
  decorators: shell.decorators,
  parameters: { chromatic: { disableSnapshot: true } },
  render: (args) => (
    <Stack
      items={{
        Event: <EventDetailView {...args} myAttribution="Lisa" />,
        Error: <EventDetailView {...args} event={null} isError />,
      }}
    />
  ),
  play: async ({ canvas, userEvent, args }) => {
    const region = (name: string) => within(canvas.getByRole('region', { name }))
    const page = region('Event')

    await userEvent.click(within(page.getByRole('group', { name: 'Your response' })).getByRole('button', { name: 'Maybe' }))
    await expect(args.onToggleMine).toHaveBeenCalledWith('MAYBE')

    await expect(page.getByText('set by Lisa')).toBeInTheDocument()
    await expect(page.getByTestId('history-dot')).toBeInTheDocument()
    await expect(within(document.body).queryByText('confirmed by you')).not.toBeInTheDocument()
    await userEvent.click(page.getByRole('button', { name: 'History' }))
    const history = within(await within(document.body).findByRole('dialog', { name: 'History' }))
    await expect(history.getAllByRole('listitem')).toHaveLength(3)
    await userEvent.keyboard('{Escape}')
    await expect(within(document.body).queryByRole('dialog')).not.toBeInTheDocument()
    await waitFor(() => expect(page.getByRole('button', { name: 'History' })).toHaveFocus())

    await userEvent.click(page.getByRole('button', { name: /Sofia — Maybe/ }))
    const sheet = within(await within(document.body).findByRole('dialog'))
    await expect(sheet.getByText(/Middle · currently maybe · you are answering for them/)).toBeInTheDocument()
    await userEvent.click(sheet.getByRole('button', { name: 'Show history' }))
    await expect(sheet.getByText('history of u-4')).toBeInTheDocument()
    await userEvent.click(sheet.getByRole('button', { name: "Can't" }))
    await expect(args.onRespond).toHaveBeenCalledWith('u-4', 'ABSENT')

    const substitutes = within(page.getByRole('region', { name: 'Substitutes' }))
    await userEvent.click(within(substitutes.getByRole('group', { name: 'Mila Jansen' })).getByRole('button', { name: 'Going' }))
    await expect(args.onSetSubstituteState).toHaveBeenCalledWith('sub-2', 'ATTENDING')
    const pill = within(substitutes.getByRole('group', { name: 'Jan de Vries' })).getByRole('button', { name: 'Maybe' })
    pill.scrollIntoView({ block: 'center' })
    const box = pill.getBoundingClientRect()
    const reach = (44 - box.height) / 2 - 1
    for (const y of [box.top - reach, box.bottom + reach]) {
      await expect(document.elementFromPoint(box.left + box.width / 2, y)).toBe(pill)
    }
    await userEvent.click(substitutes.getByRole('button', { name: 'Call in substitutes' }))
    await expect(args.onCallInSubstitutes).toHaveBeenCalledWith(null)

    await userEvent.click(page.getByRole('button', { name: /^Jan de Vries, substitute/ }))
    let subSheet = within(await within(document.body).findByRole('dialog', { name: 'Jan de Vries' }))
    await expect(subSheet.getByText('Substitute · Libero · set by Sanne')).toBeInTheDocument()
    await userEvent.click(subSheet.getByRole('button', { name: 'Take off this event' }))
    await expect(args.onTakeOffSubstitute).toHaveBeenCalledWith('sub-1')

    await userEvent.click(substitutes.getByRole('button', { name: /^Mila Jansen/ }))
    subSheet = within(await within(document.body).findByRole('dialog', { name: 'Mila Jansen' }))
    await userEvent.click(subSheet.getByRole('button', { name: "Can't" }))
    await expect(args.onSetSubstituteState).toHaveBeenCalledWith('sub-2', 'ABSENT')

    await userEvent.click(region('Error').getByRole('button', { name: /try again|retry/i }))
    await expect(args.onRetry).toHaveBeenCalled()
  },
}
