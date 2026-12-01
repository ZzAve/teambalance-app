import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, waitFor, within } from 'storybook/test'
import { Stack } from '@shared/testing/stack'
import { darkMode } from '../../../../.storybook/modes'
import { ConnectBunqView } from './ConnectBunqView'

const ACCOUNTS_SLOT = <p>Accounts and Disconnect</p>

const meta = {
  title: 'features/connect-bunq/ConnectBunqView',
  component: ConnectBunqView,
  args: {
    connected: false,
    onConnect: fn(),
  },
} satisfies Meta<typeof ConnectBunqView>

export default meta

type Story = StoryObj<typeof meta>

export const Data: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByLabelText(/Connecting gives TeamBalance bunq’s standard app access/)).not.toBeChecked()
    await expect(canvas.getByText(/bunq’s default grant also allows creating payments and draft payments/)).toBeInTheDocument()
    await expect(canvas.getByText(/You can disconnect in TeamBalance at any time, which deletes the access it stored/)).toBeInTheDocument()
    const connect = canvas.getByRole('button', { name: 'Connect Bunq' })
    await expect(connect).toBeDisabled()
    await expect(connect).toHaveAccessibleDescription('Tick the box above to continue.')
    await expect(canvas.getByRole('status')).toBeEmptyDOMElement()
  },
}

export const Shells: Story = {
  parameters: { chromatic: { modes: darkMode } },
  render: (args) => (
    <Stack
      items={{
        'Connected, no pick': <ConnectBunqView {...args} connected checking accounts={ACCOUNTS_SLOT} result="connected" />,
        'Connected, picked': <ConnectBunqView {...args} connected accountPicked accounts={ACCOUNTS_SLOT} />,
        Checking: <ConnectBunqView {...args} connected accountPicked checking accounts={ACCOUNTS_SLOT} />,
        Rejected: <ConnectBunqView {...args} connected accountPicked rejected accounts={ACCOUNTS_SLOT} />,
        Disconnected: <ConnectBunqView {...args} disconnected />,
        'Disconnected, stale declined': <ConnectBunqView {...args} disconnected result="declined" />,
        'Disconnected, stale failure': <ConnectBunqView {...args} disconnected result="error" />,
        'Failed, connected': <ConnectBunqView {...args} connected accountPicked accounts={ACCOUNTS_SLOT} result="error" />,
        Connecting: <ConnectBunqView {...args} isConnecting />,
        'Start failed': <ConnectBunqView {...args} error="Couldn’t open Bunq. Please try again." />,
        Declined: <ConnectBunqView {...args} result="declined" />,
        Failed: <ConnectBunqView {...args} result="error" />,
      }}
    />
  ),
  play: async ({ canvas }) => {
    const region = (name: string) => within(canvas.getByRole('region', { name }))

    await expect(region('Connected, no pick').getByRole('status')).toHaveTextContent('Connected, pick an account below.')
    await expect(region('Connected, picked').getByRole('status')).toHaveTextContent('Connected to bunq.')
    for (const name of ['Connected, no pick', 'Connected, picked']) {
      await expect(region(name).getByText('Accounts and Disconnect')).toBeInTheDocument()
      await expect(region(name).queryByRole('checkbox')).not.toBeInTheDocument()
      await expect(region(name).queryByRole('button', { name: 'Connect again' })).not.toBeInTheDocument()
      const reconnect = region(name).getByRole('button', { name: 'Connect a different bunq login' })
      await expect(reconnect).toBeEnabled()
      await expect(reconnect).toHaveAttribute('aria-expanded', 'false')
      await expect(reconnect).toHaveStyle({ textDecorationLine: 'underline' })
    }

    await expect(region('Checking').getByRole('status')).toBeEmptyDOMElement()
    await expect(region('Checking').getByText('Accounts and Disconnect')).toBeInTheDocument()

    const rejected = region('Rejected')
    await expect(rejected.getByRole('status')).toBeEmptyDOMElement()
    await expect(rejected.getByText('Accounts and Disconnect')).toBeInTheDocument()
    await expect(rejected.getByRole('button', { name: 'Connect a different bunq login' })).toBeEnabled()

    await expect(region('Disconnected').getByRole('status')).toHaveTextContent('Disconnected from bunq.')
    await expect(region('Disconnected').getByRole('button', { name: 'Connect Bunq' })).toBeDisabled()

    for (const name of ['Disconnected, stale declined', 'Disconnected, stale failure']) {
      await expect(region(name).getByRole('status')).toHaveTextContent('Disconnected from bunq.')
      await expect(region(name).queryByRole('alert')).not.toBeInTheDocument()
      await expect(region(name).queryByText(/You declined at Bunq/)).not.toBeInTheDocument()
    }
    // The status takes focus (the button pressed is gone). Each disconnected frame focuses its own on mount and
    // effects run in render order, so the last of them is the one that holds it. A production build (Chromatic)
    // runs those effects after play has started, so wait for them.
    await waitFor(() => expect(region('Disconnected, stale failure').getByRole('status')).toHaveFocus())

    await expect(region('Failed, connected').getByRole('alert')).toHaveTextContent('Couldn’t connect Bunq.')
    await expect(region('Failed, connected').getByRole('status')).toBeEmptyDOMElement()

    await expect(region('Connecting').getByRole('button', { name: 'Opening Bunq…' })).toBeDisabled()
    await expect(region('Connecting').getByRole('checkbox')).toBeChecked()
    await expect(region('Connecting').getByRole('checkbox')).toBeDisabled()
    await expect(region('Connecting').queryByText('Tick the box above to continue.')).not.toBeInTheDocument()

    await expect(region('Start failed').getByRole('alert')).toHaveTextContent('Couldn’t open Bunq. Please try again.')

    const declined = region('Declined').getByRole('status')
    await expect(declined).toHaveTextContent('You declined at Bunq, so nothing was connected.')
    await expect(declined).not.toHaveClass('text-red-ink')
    await expect(region('Declined').queryByRole('alert')).not.toBeInTheDocument()

    await expect(region('Failed').getByRole('alert')).toHaveTextContent('Couldn’t connect Bunq. Please try again.')
    await expect(region('Failed').getByRole('alert')).toHaveClass('text-red-ink')
    await expect(region('Failed').getByRole('status')).toBeEmptyDOMElement()
  },
}

export const Interactions: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
  args: { result: 'declined', onResultShown: fn() },
  render: (args) => (
    <Stack
      items={{
        'First connect': <ConnectBunqView {...args} focusResult />,
        Reconnect: <ConnectBunqView {...args} result={undefined} connected accountPicked accounts={ACCOUNTS_SLOT} />,
      }}
    />
  ),
  play: async ({ canvas, userEvent, args }) => {
    const first = within(canvas.getByRole('region', { name: 'First connect' }))
    const acknowledge = first.getByRole('checkbox', { name: /Connecting gives TeamBalance bunq’s standard app access/ })
    const connect = first.getByRole('button', { name: 'Connect Bunq' })

    await waitFor(() => expect(first.getByRole('status')).toHaveFocus())
    await waitFor(() => expect(args.onResultShown).toHaveBeenCalledTimes(1))

    await expect(connect).toBeDisabled()
    await expect(args.onConnect).not.toHaveBeenCalled()

    await userEvent.click(acknowledge)
    await expect(acknowledge).toBeChecked()
    await expect(connect).toBeEnabled()
    await expect(first.queryByText('Tick the box above to continue.')).not.toBeInTheDocument()
    await userEvent.click(connect)
    await expect(args.onConnect).toHaveBeenCalledTimes(1)

    await userEvent.click(acknowledge)
    await expect(connect).toBeDisabled()
    await expect(connect).toHaveAccessibleDescription('Tick the box above to continue.')

    const reconnect = within(canvas.getByRole('region', { name: 'Reconnect' }))
    const disclosure = reconnect.getByRole('button', { name: 'Connect a different bunq login' })
    await userEvent.click(disclosure)
    await expect(disclosure).toHaveFocus()
    await expect(disclosure).toHaveAttribute('aria-expanded', 'true')
    await expect(disclosure).toHaveAttribute('aria-controls', reconnect.getByRole('checkbox').closest('[id]')!.id)
    const connectAgain = reconnect.getByRole('button', { name: 'Connect again' })
    await expect(connectAgain).toBeDisabled()
    await expect(reconnect.getByRole('checkbox')).not.toBeChecked()
    await userEvent.click(reconnect.getByRole('checkbox'))
    await userEvent.click(connectAgain)
    await expect(args.onConnect).toHaveBeenCalledTimes(2)

    await userEvent.click(disclosure)
    await expect(disclosure).toHaveAttribute('aria-expanded', 'false')
    await expect(reconnect.queryByRole('checkbox')).not.toBeInTheDocument()

    await userEvent.click(disclosure)
    await expect(reconnect.getByRole('checkbox')).not.toBeChecked()
    await expect(reconnect.getByRole('button', { name: 'Connect again' })).toBeDisabled()

    await expect(args.onResultShown).toHaveBeenCalledTimes(1)
  },
}
