import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, screen } from 'storybook/test'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from './sheet'

const meta = {
  title: 'shared/ui/Sheet',
  component: Sheet,
  args: { open: true, onOpenChange: fn() },
  render: (args) => (
    <Sheet {...args}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Answer</SheetTitle>
          <SheetDescription>Pick one.</SheetDescription>
        </SheetHeader>
      </SheetContent>
    </Sheet>
  ),
} satisfies Meta<typeof Sheet>

export default meta

type Story = StoryObj<typeof meta>

export const Interactions: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
  play: async ({ userEvent, args }) => {
    const dialog = await screen.findByRole('dialog', { name: 'Answer' })
    const handle = dialog.querySelector<HTMLElement>('[data-slot="sheet-handle"]')!
    const { top } = handle.getBoundingClientRect()
    const drag = (dy: number) =>
      userEvent.pointer([
        { keys: '[MouseLeft>]', target: handle, coords: { clientX: 10, clientY: top } },
        { target: handle, coords: { clientX: 10, clientY: top + dy } },
        { keys: '[/MouseLeft]', target: handle, coords: { clientX: 10, clientY: top + dy } },
      ])

    await userEvent.pointer([
      { keys: '[MouseLeft>]', target: handle, coords: { clientX: 10, clientY: top } },
      { target: handle, coords: { clientX: 10, clientY: top + 40 } },
    ])
    await expect(dialog.style.transform).toBe('translateY(40px)')
    await userEvent.pointer({ keys: '[/MouseLeft]', target: handle })
    await expect(dialog.style.transform).toBe('')
    await expect(args.onOpenChange).not.toHaveBeenCalled()

    await drag(-60)
    await expect(args.onOpenChange).not.toHaveBeenCalled()

    await drag(120)
    await expect(args.onOpenChange).toHaveBeenCalledWith(false)
  },
}
