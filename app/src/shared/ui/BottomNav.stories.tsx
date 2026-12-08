import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect } from 'storybook/test'
import { withRouter } from '@shared/testing/router-decorator'
import { authenticatedUser, withAuthMe } from '@shared/testing/auth-decorator'
import { BottomNav } from './BottomNav'

// Covered entirely by the page composites (ADR-0032 §3): every page renders BottomNav in its real
// frame, so no story here carries a picture. The one exception is Teamless, a bar no page composite
// can show.
const meta = {
  title: 'shared/ui/BottomNav',
  component: BottomNav,
  decorators: [withAuthMe, withRouter],
} satisfies Meta<typeof BottomNav>

export default meta

type Story = StoryObj<typeof meta>

async function expectTabTargets(canvas: Parameters<NonNullable<Story['play']>>[0]['canvas']) {
  await expect(canvas.getByRole('link', { name: 'Events' })).toHaveAttribute('href', '/t/setpoint-vt')
  await expect(canvas.getByRole('link', { name: 'Team' })).toHaveAttribute('href', '/t/setpoint-vt/team')
  await expect(canvas.getByRole('link', { name: 'Money' })).toHaveAttribute('href', '/t/setpoint-vt/money')
  await expect(canvas.getByRole('link', { name: 'Profile' })).toHaveAttribute('href', '/account')
  await expect(canvas.getByRole('link', { name: 'Events' })).not.toHaveClass('pointer-events-none')
  await expect(canvas.getByRole('link', { name: 'Team' })).not.toHaveClass('pointer-events-none')
  await expect(canvas.getByRole('link', { name: 'Money' })).not.toHaveClass('pointer-events-none')
  await expect(canvas.getByRole('link', { name: 'Profile' })).not.toHaveClass('pointer-events-none')
}

export const EventsActive: Story = {
  parameters: {
    router: { initialEntries: ['/t/setpoint-vt'] },
    chromatic: { disableSnapshot: true },
  },
  play: async ({ canvas }) => {
    await expectTabTargets(canvas)
    await expect(canvas.getByRole('link', { name: 'Events' })).toHaveClass('text-blue')
    await expect(canvas.getByRole('link', { name: 'Events' })).toHaveAttribute('aria-current', 'page')
    await expect(canvas.getByRole('link', { name: 'Team' })).not.toHaveClass('text-blue')
    await expect(canvas.getByRole('link', { name: 'Money' })).not.toHaveClass('text-blue')
    await expect(canvas.getByRole('link', { name: 'Profile' })).not.toHaveClass('text-blue')
  },
}

export const EventsActiveOnSubpage: Story = {
  parameters: {
    router: { initialEntries: ['/t/setpoint-vt/events/evt-1'] },
    chromatic: { disableSnapshot: true },
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('link', { name: 'Events' })).toHaveAttribute('aria-current', 'page')
    await expect(canvas.getByRole('link', { name: 'Team' })).not.toHaveClass('text-blue')
  },
}

export const TeamActive: Story = {
  parameters: {
    router: { initialEntries: ['/t/setpoint-vt/team'] },
    chromatic: { disableSnapshot: true },
  },
  play: async ({ canvas }) => {
    await expectTabTargets(canvas)
    await expect(canvas.getByRole('link', { name: 'Team' })).toHaveClass('text-blue')
    await expect(canvas.getByRole('link', { name: 'Team' })).toHaveAttribute('aria-current', 'page')
    await expect(canvas.getByRole('link', { name: 'Events' })).not.toHaveClass('text-blue')
    await expect(canvas.getByRole('link', { name: 'Money' })).not.toHaveClass('text-blue')
    await expect(canvas.getByRole('link', { name: 'Profile' })).not.toHaveClass('text-blue')
  },
}

export const MoneyActive: Story = {
  parameters: {
    router: { initialEntries: ['/t/setpoint-vt/money'] },
    chromatic: { disableSnapshot: true },
  },
  play: async ({ canvas }) => {
    await expectTabTargets(canvas)
    await expect(canvas.getByRole('link', { name: 'Money' })).toHaveClass('text-blue')
    await expect(canvas.getByRole('link', { name: 'Money' })).toHaveAttribute('aria-current', 'page')
    await expect(canvas.getByRole('link', { name: 'Events' })).not.toHaveClass('text-blue')
    await expect(canvas.getByRole('link', { name: 'Team' })).not.toHaveClass('text-blue')
    await expect(canvas.getByRole('link', { name: 'Profile' })).not.toHaveClass('text-blue')
  },
}

export const TeamSettingsActive: Story = {
  parameters: {
    router: { initialEntries: ['/t/setpoint-vt/team/settings'] },
    chromatic: { disableSnapshot: true },
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('link', { name: 'Team' })).toHaveClass('text-blue')
    await expect(canvas.getByRole('link', { name: 'Events' })).not.toHaveClass('text-blue')
  },
}

// The Season has no tab of its own on a phone; it is opened from the Team page, so Team stays lit.
export const SeasonLightsTeam: Story = {
  parameters: {
    router: { initialEntries: ['/t/setpoint-vt/season'] },
    chromatic: { disableSnapshot: true },
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('link', { name: 'Team' })).toHaveAttribute('aria-current', 'page')
    await expect(canvas.queryByRole('link', { name: 'Season' })).not.toBeInTheDocument()
    await expect(canvas.getByRole('link', { name: 'Events' })).not.toHaveClass('text-blue')
  },
}

export const ProfileActive: Story = {
  parameters: {
    router: { initialEntries: ['/account'] },
    authMe: authenticatedUser({ id: 't1', name: 'Setpoint VT', slug: 'setpoint-vt' }),
    chromatic: { disableSnapshot: true },
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('link', { name: 'Profile' })).toHaveAttribute('href', '/account')
    await expect(canvas.getByRole('link', { name: 'Profile' })).toHaveClass('text-blue')
    await expect(canvas.getByRole('link', { name: 'Profile' })).toHaveAttribute('aria-current', 'page')
    await expect(canvas.getByRole('link', { name: 'Events' })).not.toHaveClass('text-blue')
    await expect(canvas.getByRole('link', { name: 'Team' })).not.toHaveClass('text-blue')
    await expect(canvas.getByRole('link', { name: 'Money' })).not.toHaveClass('text-blue')
    await expect(canvas.getByRole('link', { name: 'Events' })).toHaveAttribute('href', '/t/setpoint-vt')
    await expect(canvas.getByRole('link', { name: 'Team' })).toHaveAttribute('href', '/t/setpoint-vt/team')
    await expect(canvas.getByRole('link', { name: 'Money' })).toHaveAttribute('href', '/t/setpoint-vt/money')
  },
}

// A teamless caller (no slug in the path, no Active Team) gets Profile alone: the other tabs would
// only bounce back through the dispatcher `/` (ADR-0027 consequences), and Profile keeps Log out
// reachable. Shown on /onboarding, where the user is parked, so no tab is active. Keeps its picture:
// every page composite is in a Team, so none of them can show this bar (ADR-0032 §3).
export const Teamless: Story = {
  parameters: {
    router: { initialEntries: ['/onboarding'] },
    authMe: authenticatedUser(undefined),
  },
  play: async ({ canvas }) => {
    await expect(canvas.getAllByRole('link')).toHaveLength(1)
    await expect(canvas.getByRole('link', { name: 'Profile' })).toHaveAttribute('href', '/account')
    await expect(canvas.queryByRole('link', { name: 'Events' })).not.toBeInTheDocument()
    await expect(canvas.queryByRole('link', { name: 'Team' })).not.toBeInTheDocument()
    await expect(canvas.queryByRole('link', { name: 'Money' })).not.toBeInTheDocument()
  },
}

export const GetStarted: Story = {
  parameters: {
    router: { initialEntries: ['/t/setpoint-vt/get-started'] },
    chromatic: { disableSnapshot: true },
  },
  play: async ({ canvas }) => {
    await expect(canvas.getAllByRole('link')).toHaveLength(1)
    await expect(canvas.getByRole('link', { name: 'Profile' })).toHaveAttribute('href', '/account')
  },
}

export const MoneyOff: Story = {
  parameters: {
    router: { initialEntries: ['/t/setpoint-vt'] },
    authMe: {
      ...authenticatedUser({ id: 't1', name: 'Setpoint VT', slug: 'setpoint-vt' }),
      moneyPoolEnabled: false,
    },
    chromatic: { disableSnapshot: true },
  },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole('link', { name: 'Money' })).not.toBeInTheDocument()
    await expect(canvas.getByRole('link', { name: 'Events' })).toHaveAttribute('href', '/t/setpoint-vt')
    await expect(canvas.getByRole('link', { name: 'Team' })).toHaveAttribute('href', '/t/setpoint-vt/team')
    await expect(canvas.getByRole('link', { name: 'Profile' })).toHaveAttribute('href', '/account')
  },
}
