import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, userEvent, waitFor, within } from 'storybook/test'
import type { TeamRef } from '@shared/api/teams'
import { Stack } from '@shared/testing/stack'
import { TeamSwitcherView } from './TeamSwitcherView'

const SETPOINT: TeamRef = { id: 't1', name: 'Setpoint VT', slug: 'setpoint-vt' }
const TOVO: TeamRef = { id: 't2', name: 'Tovo Heren 5', slug: 'tovo-heren-5' }

const meta = {
  title: 'features/switch-team/TeamSwitcherView',
  component: TeamSwitcherView,
  args: { teams: [SETPOINT, TOVO], activeTeam: SETPOINT, onSelect: fn() },
} satisfies Meta<typeof TeamSwitcherView>

export default meta

type Story = StoryObj<typeof meta>

export const Data: Story = {
  play: async ({ canvas }) => {
    const trigger = canvas.getByRole('combobox', { name: /Current team: Setpoint VT/ })
    await expect(trigger).toBeInTheDocument()
    await expect(within(document.body).queryByRole('listbox')).not.toBeInTheDocument()
  },
}

export const Shells: Story = {
  render: (args) => (
    <Stack
      items={{
        'Single team': <TeamSwitcherView {...args} teams={[SETPOINT]} />,
        'No active team': <TeamSwitcherView {...args} activeTeam={null} />,
      }}
    />
  ),
  play: async ({ canvas }) => {
    const region = (name: string) => within(canvas.getByRole('region', { name }))

    await expect(region('Single team').getByText('Setpoint VT')).toBeInTheDocument()
    await expect(region('Single team').queryByRole('button')).not.toBeInTheDocument()

    await expect(region('No active team').queryByText('Setpoint VT')).not.toBeInTheDocument()
  },
}

export const MenuOpen: Story = {
  // The menu is `absolute right-0` against a wrapper that is only as wide as the trigger — on the
  // real page that trigger sits in the shell header, near the right edge, so the menu opens leftward
  // into room that's there. Bare, the trigger sits flush at the canvas's left edge, so the menu's
  // right-aligned edge lands off-canvas. This decorator puts the trigger where the page always does
  // (same fix as EventFiltersView:Open).
  decorators: [
    (Story) => (
      <div className="flex justify-end">
        <Story />
      </div>
    ),
  ],
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole('combobox', { name: /Current team: Setpoint VT/ }))
    const menu = within(document.body)
    await expect(await menu.findByRole('listbox')).toBeInTheDocument()
    await expect(menu.getByRole('option', { name: /Setpoint VT/ })).toHaveAttribute('aria-selected', 'true')
    await expect(menu.getByRole('option', { name: /Tovo Heren 5/ })).toHaveAttribute('aria-selected', 'false')
  },
}

export const Interactions: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
  play: async ({ canvas, args }) => {
    const menu = within(document.body)

    await userEvent.click(canvas.getByRole('combobox', { name: /Current team: Setpoint VT/ }))
    await userEvent.click(await menu.findByRole('option', { name: /Setpoint VT/ }))
    await expect(args.onSelect).not.toHaveBeenCalled()
    await waitFor(() => expect(menu.queryByRole('listbox')).not.toBeInTheDocument())

    await userEvent.click(canvas.getByRole('combobox', { name: /Current team: Setpoint VT/ }))
    await userEvent.click(await menu.findByRole('option', { name: /Tovo Heren 5/ }))
    await expect(args.onSelect).toHaveBeenCalledWith('tovo-heren-5')
  },
}
