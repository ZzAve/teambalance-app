import type { ReactNode } from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, within } from 'storybook/test'
import { Stack } from '@shared/testing/stack'
import { darkMode } from '../../../../.storybook/modes'
import { AttendanceToggle, type AttendanceState } from './AttendanceToggle'

// Token-sensitive component (ADR-0035 §3): the pressed states carry the semantic attendance colours
// (green/gold/red), which a token or Tailwind bump can break in dark while light stays green. Modes
// at the meta level give every state a light *and* a dark baseline.
const VARIANTS: Record<string, { value: AttendanceState; disabled?: boolean }> = {
  attending: { value: 'ATTENDING' },
  maybe: { value: 'MAYBE' },
  absent: { value: 'ABSENT' },
  notResponded: { value: 'NOT_RESPONDED' },
  disabled: { value: 'ATTENDING', disabled: true },
}

const meta = {
  title: 'features/attendance-toggle/AttendanceToggle',
  component: AttendanceToggle,
  args: { onToggle: fn() },
  parameters: { chromatic: { modes: darkMode } },
} satisfies Meta<typeof AttendanceToggle>

export default meta

type Story = StoryObj<typeof meta>

async function expectPressed(canvas: ReturnType<typeof within>, pressedName: string) {
  for (const name of ['Going', 'Maybe', "Can't"]) {
    await expect(canvas.getByRole('button', { name })).toHaveAttribute(
      'aria-pressed',
      String(name === pressedName),
    )
  }
}

export const Gallery: Story = {
  // Unused by render below — every variant supplies its own `value` — but required to satisfy the
  // story's prop contract (`value` is required on AttendanceToggle).
  args: { value: 'ATTENDING' },
  render: (args) => (
    <Stack
      columns="grid-cols-1"
      items={Object.fromEntries(
        Object.entries(VARIANTS).map(([name, props]): [string, ReactNode] => [
          name,
          <div data-testid={`variant-${name}`}>
            <AttendanceToggle {...args} {...props} />
          </div>,
        ]),
      )}
    />
  ),
  play: async ({ canvas }) => {
    const variant = (name: keyof typeof VARIANTS) => within(canvas.getByTestId(`variant-${name}`))

    await expectPressed(variant('attending'), 'Going')
    await expectPressed(variant('maybe'), 'Maybe')
    await expectPressed(variant('absent'), "Can't")
    await expectPressed(variant('notResponded'), '')

    for (const name of ['Going', 'Maybe', "Can't"]) {
      await expect(variant('disabled').getByRole('button', { name })).toBeDisabled()
    }
  },
}

export const Interactions: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
  args: { value: 'NOT_RESPONDED' },
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Going' }))
    await expect(args.onToggle).toHaveBeenCalledWith('ATTENDING')
  },
}
