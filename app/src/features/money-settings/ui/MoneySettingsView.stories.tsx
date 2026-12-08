import { useState, type ComponentProps } from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, waitFor, within } from 'storybook/test'
import { Stack } from '@shared/testing/stack'
import { MoneySettingsView } from './MoneySettingsView'

const meta = {
  title: 'features/money-settings/MoneySettingsView',
  component: MoneySettingsView,
  args: {
    settings: { enabled: true, beerPrice: 270, bunqMeLink: 'https://bunq.me/setpointvt' },
    onSave: fn(),
    onRetry: fn(),
  },
} satisfies Meta<typeof MoneySettingsView>

export default meta

type Story = StoryObj<typeof meta>

function SaveRoundTrip(args: ComponentProps<typeof MoneySettingsView>) {
  const [settings, setSettings] = useState(args.settings)
  const [saved, setSaved] = useState(false)
  return (
    <MoneySettingsView
      {...args}
      settings={settings}
      saved={saved}
      onSave={(next) => {
        args.onSave(next)
        setSettings({ ...next, bunqMeLink: `https://${next.bunqMeLink?.replace(/^https?:\/\//, '')}` })
        setSaved(true)
      }}
    />
  )
}

export const Data: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('switch', { name: 'Show the money pool to the team' })).toBeChecked()
    await expect(canvas.getByLabelText('Beer price (€)')).toHaveValue('2,70')
    await expect(canvas.getByLabelText('bunq.me link')).toHaveValue('https://bunq.me/setpointvt')
    await expect(canvas.getByRole('button', { name: 'Save money pool' })).toBeDisabled()
  },
}

export const Shells: Story = {
  render: (args) => (
    <Stack
      items={{
        Loading: <MoneySettingsView {...args} settings={undefined} isLoading />,
        Error: <MoneySettingsView {...args} settings={undefined} isError />,
        'Off without price': <MoneySettingsView {...args} settings={{ enabled: false, beerPrice: undefined, bunqMeLink: undefined }} />,
        'Save failed': <MoneySettingsView {...args} error="Could not save the money pool settings. Please try again." />,
        Saving: <MoneySettingsView {...args} isSaving />,
      }}
    />
  ),
  play: async ({ canvas, args, userEvent }) => {
    const region = (name: string) => within(canvas.getByRole('region', { name }))

    await expect(region('Loading').getByRole('status')).toHaveTextContent('Loading…')
    await expect(region('Loading').queryByRole('button', { name: 'Save money pool' })).not.toBeInTheDocument()

    await expect(region('Error').getByRole('alert')).toHaveTextContent("Couldn't load the money pool settings. Please try again.")
    await expect(region('Error').queryByRole('button', { name: 'Save money pool' })).not.toBeInTheDocument()
    await userEvent.click(region('Error').getByRole('button', { name: 'Retry' }))
    await expect(args.onRetry).toHaveBeenCalled()

    await expect(region('Off without price').getByRole('switch')).not.toBeChecked()
    await expect(region('Off without price').getByLabelText('Beer price (€)')).toHaveValue('')
    await expect(region('Off without price').getByRole('button', { name: 'Save money pool' })).toBeDisabled()
    await expect(region('Off without price').getByText(/Money tab and page are hidden for everyone in the team/)).toBeInTheDocument()

    await expect(region('Save failed').getByRole('alert')).toHaveTextContent('Could not save the money pool settings. Please try again.')
    await expect(region('Save failed').getByRole('button', { name: 'Save money pool' })).toBeDisabled()

    await expect(region('Saving').getByRole('button', { name: 'Saving…' })).toBeDisabled()
  },
}

export const Interactions: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
  render: (args) => <SaveRoundTrip {...args} />,
  play: async ({ canvas, canvasElement, userEvent, args }) => {
    const price = canvas.getByLabelText('Beer price (€)')
    const link = canvas.getByLabelText('bunq.me link')
    const save = canvas.getByRole('button', { name: 'Save money pool' })

    // Each field has a polite live region that is mounted from the start and empty until it has an
    // error, so the error is announced when it appears (a region added together with its text is not).
    const [priceErrors, linkErrors] = Array.from(canvasElement.querySelectorAll('[aria-live="polite"]'))
    await expect(canvasElement.querySelectorAll('[aria-live="polite"]')).toHaveLength(2)
    await expect(priceErrors).toHaveAttribute('aria-atomic', 'true')
    await expect(priceErrors).toBeEmptyDOMElement()
    await expect(linkErrors).toBeEmptyDOMElement()

    await userEvent.clear(price)
    await userEvent.type(price, '0')
    await waitFor(() => expect(priceErrors).toHaveTextContent('Enter a price between €0,01 and €100,00.'))
    await waitFor(() => expect(price).toHaveAccessibleDescription('Enter a price between €0,01 and €100,00.'))
    await expect(price).toBeInvalid()
    await expect(canvas.queryByRole('alert')).not.toBeInTheDocument()
    await expect(save).toBeDisabled()

    await userEvent.clear(price)
    await userEvent.type(price, '3,10')
    await userEvent.clear(link)
    await userEvent.type(link, 'https://evil.example/x')
    await waitFor(() => expect(linkErrors).toHaveTextContent('Use a link like https://bunq.me/yourteam.'))
    await expect(priceErrors).toBeEmptyDOMElement()
    await waitFor(() => expect(link).toHaveAccessibleDescription('Use a link like https://bunq.me/yourteam.'))
    await expect(link).toBeInvalid()
    await expect(canvas.queryByRole('alert')).not.toBeInTheDocument()
    await expect(price).toBeValid()
    await expect(save).toBeDisabled()

    await userEvent.clear(link)
    await userEvent.type(link, 'bunq.me/newteam')
    await userEvent.click(canvas.getByText('Show the money pool to the team'))
    await expect(canvas.getByRole('switch', { name: 'Show the money pool to the team' })).not.toBeChecked()
    await expect(save).toBeEnabled()
    const status = canvas.getByRole('status')
    await userEvent.click(save)
    await expect(args.onSave).toHaveBeenCalledWith({ enabled: false, beerPrice: 310, bunqMeLink: 'bunq.me/newteam' })

    // Only the draft starts over: the Save button and the status region stay the same nodes, so "Saved"
    // is announced. Not asserted: keyboard focus. A focused button that becomes disabled (saving starts)
    // drops focus to <body> in Chromium, which this harness never does because it does not disable it.
    await expect(canvas.getByRole('button', { name: 'Save money pool' })).toBe(save)
    await expect(canvas.getByRole('status')).toBe(status)

    await expect(canvas.getByLabelText('bunq.me link')).toHaveValue('https://bunq.me/newteam')
    await expect(canvas.getByRole('status')).toHaveTextContent('Saved')
    await expect(canvas.getByRole('button', { name: 'Save money pool' })).toBeDisabled()
  },
}
