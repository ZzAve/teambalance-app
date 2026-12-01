import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, within } from 'storybook/test'
import { Stack } from '@shared/testing/stack'
import { UpdateToast } from './UpdateToast'

const meta = {
  title: 'shared/ui/UpdateToast',
  component: UpdateToast,
  args: { show: true, onReload: fn() },
} satisfies Meta<typeof UpdateToast>

export default meta

type Story = StoryObj<typeof meta>

export const Gallery: Story = {
  render: () => (
    <Stack
      items={{
        Hidden: <UpdateToast show={false} onReload={fn()} />,
        // UpdateToast is `fixed`, which has no containing block of its own: bare, it pins to the
        // Storybook canvas's viewport rather than to this region, so it drifts away from the "Shown"
        // label down to wherever the capture's own height ends up — the same escape BottomNav makes
        // out of a Stack, by the same CSS mechanism. No app-shell decorator applies here (the toast is
        // mounted at the app root, never inside a page composite), so instead `contain-layout` makes
        // this box itself the containing block: the toast's `bottom-[6rem]` now measures from its
        // bottom edge, landing the pill right under its label with the gap below it that is really the
        // clearance it always keeps above the bottom nav.
        Shown: (
          <div className="relative h-40 contain-layout">
            <UpdateToast show onReload={fn()} />
          </div>
        ),
      }}
    />
  ),
  play: async ({ canvas }) => {
    const region = (name: string) => within(canvas.getByRole('region', { name }))

    await expect(region('Hidden').queryByRole('alert')).not.toBeInTheDocument()

    await expect(region('Shown').getByText(/new version is available/i)).toBeInTheDocument()
  },
}

export const Interactions: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(canvas.getByRole('button', { name: /reload/i }))
    await expect(args.onReload).toHaveBeenCalled()
  },
}
