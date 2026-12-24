import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, waitFor, within } from 'storybook/test'
import type { Member } from '@shared/api/members'
import type { Position } from '@shared/api/positions'
import { Stack } from '@shared/testing/stack'
import { withRouter } from '@shared/testing/router-decorator'
import { MemberRosterView } from './MemberRosterView'

const POSITIONS: Position[] = [
  { id: 'p1', label: 'Setter', kind: 'PLAYING' },
  { id: 'p2', label: 'Libero', kind: 'PLAYING' },
]

const MEMBERS: Member[] = [
  { userId: 'u1', displayName: 'Ada Lovelace', role: 'ADMIN', position: POSITIONS[0], onboarded: true, shirtNumber: 12, photoVersion: undefined, hasAccount: true },
  { userId: 'u2', displayName: 'Grace Hopper', role: 'ADMIN', position: undefined, onboarded: true, shirtNumber: undefined, photoVersion: undefined, hasAccount: true },
  { userId: 'u3', displayName: 'Alan Turing', role: 'USER', position: POSITIONS[1], onboarded: true, shirtNumber: 1, photoVersion: undefined, hasAccount: true },
  { userId: 'u4', displayName: 'Katherine Johnson', role: 'USER', position: undefined, onboarded: true, shirtNumber: 112, photoVersion: undefined, hasAccount: true },
]

const meta = {
  title: 'features/manage-members/MemberRosterView',
  component: MemberRosterView,
  decorators: [withRouter],
  parameters: { router: { initialEntries: ['/t/setpoint-vt/team'] } },
  args: { members: MEMBERS, onRetry: fn() },
} satisfies Meta<typeof MemberRosterView>

export default meta

type Story = StoryObj<typeof meta>

const WITH_ACCOUNTLESS: Member[] = [
  MEMBERS[0],
  { userId: 'u5', displayName: 'Sanne de Vries', role: 'USER', position: undefined, onboarded: false, shirtNumber: 7, photoVersion: undefined, hasAccount: false },
]

const badgeIn = (element: HTMLElement) => element.querySelector('[data-slot="no-account"]')

export const Data: Story = {
  args: { members: WITH_ACCOUNTLESS, canAdd: true },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('link', { name: 'Sanne de Vries, no account' })).toBeInTheDocument()
    await expect(badgeIn(canvas.getByRole('link', { name: 'Sanne de Vries, no account' }))).toBeInTheDocument()
    await expect(badgeIn(canvas.getByRole('link', { name: 'Ada Lovelace' }))).not.toBeInTheDocument()
    await expect(canvas.getByRole('button', { name: 'Add' })).toBeInTheDocument()
  },
}

export const Shells: Story = {
  render: (args) => (
    <Stack
      items={{
        Loading: <MemberRosterView {...args} members={undefined} isLoading />,
        Error: <MemberRosterView {...args} members={undefined} isError />,
        Empty: <MemberRosterView {...args} members={[]} />,
        'Empty, Admin': <MemberRosterView {...args} members={[]} canAdd />,
        // An API from before `hasAccount` sends no such field: that is not "no account".
        'Old API': <MemberRosterView {...args} members={[{ ...MEMBERS[0], hasAccount: undefined as unknown as boolean }]} />,
        Faces: <MemberRosterView {...args} />,
      }}
    />
  ),
  play: async ({ canvas, args, userEvent }) => {
    const region = (name: string) => within(canvas.getByRole('region', { name }))
    await expect(region('Loading').getByRole('status')).toHaveTextContent('Loading…')
    await expect(region('Error').getByText(/couldn't load members/i)).toBeInTheDocument()
    await userEvent.click(region('Error').getByRole('button', { name: 'Retry' }))
    await expect(args.onRetry).toHaveBeenCalled()
    await expect(region('Empty').getByText('No members yet.')).toBeInTheDocument()
    await expect(region('Empty, Admin').getByRole('button', { name: 'Add' })).toBeInTheDocument()
    await expect(region('Faces').queryByRole('button', { name: 'Add' })).not.toBeInTheDocument()
    await expect(badgeIn(region('Old API').getByRole('link', { name: 'Ada Lovelace' }))).not.toBeInTheDocument()

    const faces = region('Faces').getAllByRole('link')
    await expect(faces.map((a) => a.getAttribute('aria-label'))).toEqual([
      'Alan Turing',
      'Ada Lovelace',
      'Katherine Johnson',
      'Grace Hopper',
    ])
    await expect(region('Faces').getByRole('link', { name: 'Ada Lovelace' })).toHaveAttribute('href', '/t/setpoint-vt/team/u1')
    await expect(region('Faces').getByLabelText('Shirt number 112')).toBeInTheDocument()
    await expect(region('Faces').getByText('AL')).toBeInTheDocument()
  },
}

export const Interactions: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
  args: { canAdd: true, onShareInvite: fn(), onAddByName: fn() },
  play: async ({ canvas, args, userEvent }) => {
    const body = within(document.body)
    const choose = async (entry: string) => {
      await userEvent.click(canvas.getByRole('button', { name: 'Add' }))
      await userEvent.click(within(await body.findByRole('dialog')).getByRole('button', { name: entry }))
      await waitFor(() => expect(body.queryByRole('dialog')).not.toBeInTheDocument())
    }

    await choose('Share the team invite link')
    await expect(args.onShareInvite).toHaveBeenCalledOnce()
    await choose('Add a member by name')
    await expect(args.onAddByName).toHaveBeenCalledOnce()
  },
}
