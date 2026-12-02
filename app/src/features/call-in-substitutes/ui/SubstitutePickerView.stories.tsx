import { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, within } from 'storybook/test'
import { SubstituteError } from '@shared/api/substitutes'
import { makeSubstitute } from '@shared/testing/event-fixtures'
import { SubstitutePickerView } from './SubstitutePickerView'

// A 44px target can lay out a hair under 44 (43.99994 was measured in the EventCard stories).
const MIN_TARGET_HEIGHT = 44 - 0.01

const POSITIONS = [
  { id: 'pos-setter', label: 'Setter' },
  { id: 'pos-libero', label: 'Libero' },
]

const LIBERO = { id: 'pos-libero', label: 'Libero' }

const TEAM_LIST = [
  { id: 'sub-1', name: 'Jan de Vries', position: LIBERO, shirtNumber: undefined },
  { id: 'sub-2', name: 'Mila Jansen', position: undefined, shirtNumber: undefined },
  { id: 'sub-3', name: 'Kees Bakker', position: { id: 'pos-setter', label: 'Setter' }, shirtNumber: undefined },
  { id: 'sub-4', name: 'Pieter Smit', position: { id: 'pos-setter', label: 'Setter' }, shirtNumber: undefined },
]

const ON_EVENT = [
  makeSubstitute('sub-1', 'Jan de Vries', { position: LIBERO }),
  makeSubstitute('sub-2', 'Mila Jansen', { state: 'MAYBE' }),
  makeSubstitute('sub-4', 'Pieter Smit', { state: 'ABSENT' }),
]

const meta = {
  title: 'features/call-in-substitutes/SubstitutePickerView',
  component: SubstitutePickerView,
  args: {
    open: true,
    eventTitle: 'League Match vs Smash United',
    positions: POSITIONS,
    substitutes: TEAM_LIST,
    onEvent: ON_EVENT,
    onSetState: fn(),
    onCreate: fn(),
    onClose: fn(),
    onRetry: fn(),
    onRetryPositions: fn(),
  },
} satisfies Meta<typeof SubstitutePickerView>

export default meta

type Story = StoryObj<typeof meta>

export const Data: Story = {
  args: { position: LIBERO },
  play: async () => {
    const sheet = within(await within(document.body).findByRole('dialog', { name: 'Find a Libero' }))
    const plays = within(sheet.getByRole('group', { name: 'Plays Libero' }))
    await expect(plays.getAllByRole('group').map((g) => g.getAttribute('aria-label'))).toEqual(['Jan de Vries'])
    const others = within(sheet.getByRole('group', { name: 'Others' }))
    await expect(others.getAllByRole('group').map((g) => g.getAttribute('aria-label'))).toEqual([
      'Mila Jansen',
      'Kees Bakker',
      'Pieter Smit',
    ])
    const jan = within(sheet.getByRole('group', { name: 'Jan de Vries' }))
    await expect(jan.getByRole('button', { name: 'Going' })).toHaveAttribute('aria-pressed', 'true')
    await expect(jan.getByText('Libero')).toBeInTheDocument()
    const mila = within(sheet.getByRole('group', { name: 'Mila Jansen' }))
    await expect(mila.getByRole('button', { name: 'Maybe' })).toHaveAttribute('aria-pressed', 'true')
    const pieter = within(sheet.getByRole('group', { name: 'Pieter Smit' }))
    await expect(pieter.getByRole('button', { name: "Can't" })).toHaveAttribute('aria-pressed', 'true')
    const kees = within(sheet.getByRole('group', { name: 'Kees Bakker' }))
    await expect(kees.getByRole('button', { name: 'Going' })).toHaveAttribute('aria-pressed', 'false')
    await expect(sheet.queryByRole('button', { name: /take off/i })).not.toBeInTheDocument()
  },
}

export const Shells: Story = {
  args: { substitutes: [], onEvent: [], positions: [], positionsError: true },
  render: function Render(args) {
    const [retried, setRetried] = useState(false)
    return (
      <SubstitutePickerView
        {...args}
        isError={!retried}
        isLoading={retried}
        onRetry={() => {
          args.onRetry?.()
          setRetried(true)
        }}
      />
    )
  },
  play: async ({ userEvent, args }) => {
    const sheet = within(await within(document.body).findByRole('dialog', { name: 'Call in substitutes' }))
    await expect(sheet.getByRole('alert')).toHaveTextContent("Couldn't load the list.")
    await expect(sheet.queryByText('Nobody on the list yet.')).not.toBeInTheDocument()
    await expect(sheet.queryByRole('group', { name: 'Others' })).not.toBeInTheDocument()

    await userEvent.click(sheet.getByRole('button', { name: 'Try again' }))
    await expect(args.onRetry).toHaveBeenCalled()
    await expect(await sheet.findByText('Loading the list…')).toBeInTheDocument()
    await expect(sheet.queryByText('Nobody on the list yet.')).not.toBeInTheDocument()

    await userEvent.click(sheet.getByRole('button', { name: /New substitute/ }))
    await expect(sheet.getByLabelText('Name')).toBeInTheDocument()
    await expect(sheet.getByRole('button', { name: 'None' })).toHaveAttribute('aria-pressed', 'true')
    await expect(sheet.queryByRole('button', { name: 'Setter' })).not.toBeInTheDocument()
    await expect(sheet.getByRole('alert')).toHaveTextContent("Couldn't load the positions.")
    await userEvent.click(sheet.getByRole('button', { name: 'Try again' }))
    await expect(args.onRetryPositions).toHaveBeenCalled()
    await expect(sheet.getByRole('button', { name: 'Add as Maybe' })).toBeDisabled()
  },
}

// Rendered with `isError` on top of a loaded list: a transient refetch error keeps the data on screen rather than replacing it with the shell.
export const Interactions: Story = {
  args: { position: LIBERO, isError: true },
  parameters: { chromatic: { disableSnapshot: true } },
  play: async ({ userEvent, args }) => {
    const sheet = within(await within(document.body).findByRole('dialog', { name: 'Find a Libero' }))
    await expect(sheet.getByRole('group', { name: 'Plays Libero' })).toBeInTheDocument()
    await expect(sheet.queryByRole('alert')).not.toBeInTheDocument()

    await userEvent.click(within(sheet.getByRole('group', { name: 'Kees Bakker' })).getByRole('button', { name: 'Going' }))
    await expect(args.onSetState).toHaveBeenCalledWith('sub-3', 'ATTENDING')
    await userEvent.click(within(sheet.getByRole('group', { name: 'Jan de Vries' })).getByRole('button', { name: 'Maybe' }))
    await expect(args.onSetState).toHaveBeenCalledWith('sub-1', 'MAYBE')
    await userEvent.click(within(sheet.getByRole('group', { name: 'Mila Jansen' })).getByRole('button', { name: "Can't" }))
    await expect(args.onSetState).toHaveBeenCalledWith('sub-2', 'ABSENT')

    const pill = within(sheet.getByRole('group', { name: 'Kees Bakker' })).getByRole('button', { name: 'Maybe' })
    const box = pill.getBoundingClientRect()
    const reach = (44 - box.height) / 2 - 1
    for (const y of [box.top - reach, box.bottom + reach]) {
      await expect(document.elementFromPoint(box.left + box.width / 2, y)).toBe(pill)
    }

    await userEvent.click(sheet.getByRole('button', { name: /New substitute/ }))
    const add = sheet.getByRole('button', { name: 'Add as Maybe' })
    await expect(add).toBeDisabled()
    await expect(sheet.getByRole('button', { name: 'Libero' })).toHaveAttribute('aria-pressed', 'true')
    for (const label of ['Setter', 'Libero', 'None']) {
      const chip = sheet.getByRole('button', { name: label })
      chip.scrollIntoView({ block: 'center' })
      const box = chip.getBoundingClientRect()
      await expect(box.height).toBeGreaterThanOrEqual(MIN_TARGET_HEIGHT)
      for (const y of [box.top + 1, box.bottom - 1]) {
        await expect(document.elementFromPoint(box.left + box.width / 2, y)).toBe(chip)
      }
    }
    await userEvent.type(sheet.getByLabelText('Name'), 'Anouk de Boer')
    await userEvent.click(add)
    await expect(args.onCreate).toHaveBeenCalledWith('Anouk de Boer', 'pos-libero')
    await expect(await sheet.findByRole('button', { name: /New substitute/ })).toBeInTheDocument()

    await userEvent.click(sheet.getByRole('button', { name: /New substitute/ }))
    await userEvent.type(sheet.getByLabelText('Name'), 'Sanne Vos')
    await userEvent.click(sheet.getByRole('button', { name: 'None' }))
    await userEvent.click(sheet.getByRole('button', { name: 'Add as Maybe' }))
    await expect(args.onCreate).toHaveBeenCalledWith('Sanne Vos', null)
    await expect(await sheet.findByRole('button', { name: /New substitute/ })).toBeInTheDocument()

    await userEvent.click(sheet.getByRole('button', { name: /New substitute/ }))
    await userEvent.type(sheet.getByLabelText('Name'), ' kees BAKKER ')
    await expect(sheet.getByRole('alert')).toHaveTextContent('Kees Bakker is already on the list — find them above.')
    await expect(sheet.getByRole('button', { name: 'Add as Maybe' })).toBeDisabled()
    await userEvent.type(sheet.getByLabelText('Name'), 'jr')
    await expect(sheet.queryByRole('alert')).not.toBeInTheDocument()
    await expect(args.onCreate).not.toHaveBeenCalledWith(expect.stringMatching(/kees/i), expect.anything())

    args.onCreate.mockRejectedValueOnce(new SubstituteError('Kees Bakker jr is already on the list.', 409))
    await userEvent.click(sheet.getByRole('button', { name: 'Add as Maybe' }))
    await expect(args.onCreate).toHaveBeenCalledWith('kees BAKKER jr', 'pos-libero')
    await expect(await sheet.findByRole('alert')).toHaveTextContent('Kees Bakker jr is already on the list.')
    await expect(sheet.getByLabelText('Name')).toHaveValue(' kees BAKKER jr')
    args.onCreate.mockRejectedValueOnce(new Error('offline'))
    await userEvent.click(sheet.getByRole('button', { name: 'Add as Maybe' }))
    await expect(await sheet.findByRole('alert')).toHaveTextContent("Couldn't add the substitute — please try again.")
    await expect(sheet.getByLabelText('Name')).toHaveValue(' kees BAKKER jr')
    await userEvent.click(sheet.getByRole('button', { name: 'Add as Maybe' }))
    await expect(await sheet.findByRole('button', { name: /New substitute/ })).toBeInTheDocument()

    await userEvent.click(sheet.getByRole('button', { name: /New substitute/ }))
    await userEvent.type(sheet.getByLabelText('Name'), 'Half')
    await userEvent.click(sheet.getByRole('button', { name: 'Done' }))
    await expect(args.onClose).toHaveBeenCalled()
    await expect(sheet.queryByLabelText('Name')).not.toBeInTheDocument()

    let settle = () => {}
    args.onCreate.mockReturnValueOnce(new Promise<void>((resolve) => (settle = resolve)))
    await userEvent.click(sheet.getByRole('button', { name: /New substitute/ }))
    await expect(sheet.getByLabelText('Name')).toHaveValue('')
    await userEvent.type(sheet.getByLabelText('Name'), 'Sanne Vos')
    await userEvent.click(sheet.getByRole('button', { name: 'Add as Maybe' }))
    await expect(await sheet.findByRole('button', { name: 'Adding…' })).toBeDisabled()
    await expect(sheet.getByLabelText('Name')).toHaveValue('Sanne Vos')

    await userEvent.click(sheet.getByRole('button', { name: 'Done' }))
    await userEvent.click(sheet.getByRole('button', { name: /New substitute/ }))
    await userEvent.type(sheet.getByLabelText('Name'), 'Bram Visser')
    await expect(sheet.getByRole('button', { name: 'Add as Maybe' })).toBeEnabled()
    settle()
    await new Promise((resolve) => setTimeout(resolve, 0))
    await expect(sheet.getByLabelText('Name')).toHaveValue('Bram Visser')
  },
}
