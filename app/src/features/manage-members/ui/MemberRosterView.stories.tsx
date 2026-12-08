import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, within } from 'storybook/test'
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
  { userId: 'u1', displayName: 'Ada Lovelace', role: 'ADMIN', position: POSITIONS[0], onboarded: true, shirtNumber: 12, photoVersion: undefined },
  { userId: 'u2', displayName: 'Grace Hopper', role: 'ADMIN', position: undefined, onboarded: true, shirtNumber: undefined, photoVersion: undefined },
  { userId: 'u3', displayName: 'Alan Turing', role: 'USER', position: POSITIONS[1], onboarded: true, shirtNumber: 1, photoVersion: undefined },
  { userId: 'u4', displayName: 'Katherine Johnson', role: 'USER', position: undefined, onboarded: true, shirtNumber: 112, photoVersion: undefined },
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

export const Shells: Story = {
  render: (args) => (
    <Stack
      items={{
        Loading: <MemberRosterView {...args} members={undefined} isLoading />,
        Error: <MemberRosterView {...args} members={undefined} isError />,
        Empty: <MemberRosterView {...args} members={[]} />,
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
