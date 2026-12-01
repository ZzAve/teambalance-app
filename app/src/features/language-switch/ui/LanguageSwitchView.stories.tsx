import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn } from 'storybook/test'
import { LanguageSwitchView } from './LanguageSwitchView'

const meta = {
  title: 'features/language-switch/LanguageSwitchView',
  component: LanguageSwitchView,
  args: { value: 'en', onChange: fn() },
} satisfies Meta<typeof LanguageSwitchView>

export default meta

type Story = StoryObj<typeof meta>

export const Data: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('radiogroup', { name: 'Language' })).toBeVisible()
    await expect(canvas.getByRole('radio', { name: 'English' })).toBeChecked()
    await expect(canvas.getByRole('radio', { name: 'Nederlands' })).not.toBeChecked()
  },
}

export const Interactions: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
  play: async ({ canvas, userEvent, args, step }) => {
    await step('picking Nederlands reports nl', async () => {
      await userEvent.click(canvas.getByRole('radio', { name: 'Nederlands' }))
      await expect(args.onChange).toHaveBeenLastCalledWith('nl')
    })
  },
}

export const Saving: Story = {
  args: { isSaving: true },
  parameters: { chromatic: { disableSnapshot: true } },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('radio', { name: 'Nederlands' })).toBeDisabled()
    await expect(canvas.getByRole('radio', { name: 'English' })).toBeDisabled()
  },
}
