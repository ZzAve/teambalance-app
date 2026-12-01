import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, within } from 'storybook/test'
import { Stack } from '@shared/testing/stack'
import { darkMode } from '../../../../.storybook/modes'
import { ThemeToggleView } from './ThemeToggleView'

const meta = {
  title: 'features/theme-toggle/ThemeToggleView',
  component: ThemeToggleView,
  args: { value: 'system', onChange: fn() },
} satisfies Meta<typeof ThemeToggleView>

export default meta

type Story = StoryObj<typeof meta>

export const Data: Story = {
  parameters: { chromatic: { modes: darkMode } },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('radio', { name: 'System' })).toBeChecked()
    await expect(canvas.getByRole('radio', { name: 'Light' })).not.toBeChecked()
    await expect(canvas.getByRole('radio', { name: 'Dark' })).not.toBeChecked()
  },
}

export const Shells: Story = {
  render: (args) => (
    <Stack
      items={{
        Light: <ThemeToggleView {...args} value="light" />,
        Dark: <ThemeToggleView {...args} value="dark" />,
      }}
    />
  ),
  play: async ({ canvas }) => {
    const region = (name: string) => within(canvas.getByRole('region', { name }))

    await expect(region('Light').getByRole('radio', { name: 'Light' })).toBeChecked()
    await expect(region('Light').getByRole('radio', { name: 'System' })).not.toBeChecked()

    await expect(region('Dark').getByRole('radio', { name: 'Dark' })).toBeChecked()
    await expect(region('Dark').getByRole('radio', { name: 'System' })).not.toBeChecked()
  },
}

export const Interactions: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
  globals: { theme: 'dark' },
  render: (args) => (
    <Stack
      items={{
        'From system': <ThemeToggleView {...args} />,
        'From dark': <ThemeToggleView {...args} value="dark" />,
      }}
    />
  ),
  play: async ({ canvas, userEvent, args }) => {
    const region = (name: string) => within(canvas.getByRole('region', { name }))

    // Prove the layer is live rather than merely requested: the control's surface must resolve to
    // the dark card token, not the cream one.
    const surface = region('From dark').getByRole('radiogroup')
    await expect(getComputedStyle(surface).backgroundColor).toBe('rgb(29, 27, 23)')
    await expect(document.documentElement.classList.contains('dark')).toBe(true)

    await userEvent.click(region('From system').getByRole('radio', { name: 'Dark' }))
    await expect(args.onChange).toHaveBeenLastCalledWith('dark')

    await userEvent.click(region('From dark').getByRole('radio', { name: 'System' }))
    await expect(args.onChange).toHaveBeenLastCalledWith('system')
  },
}
