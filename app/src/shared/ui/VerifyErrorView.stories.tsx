import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, within } from 'storybook/test'
import { withRouter } from '@shared/testing/router-decorator'
import { Stack } from '@shared/testing/stack'
import { VerifyErrorView } from './VerifyErrorView'

const meta = {
  title: 'shared/ui/VerifyErrorView',
  component: VerifyErrorView,
  decorators: [withRouter],
  args: { onLogout: fn() },
} satisfies Meta<typeof VerifyErrorView>

export default meta

type Story = StoryObj<typeof meta>

export const Gallery: Story = {
  args: { message: '' },
  render: (args) => (
    <Stack
      items={{
        Stranded: (
          <VerifyErrorView
            {...args}
            message="Your sign-in worked, but the invite link has expired or is no longer valid. Ask your team admin for a new invitation."
          />
        ),
        LoggedOut: (
          <VerifyErrorView
            {...args}
            message="This link has expired or already been used. Request a new one."
            onLogout={undefined}
          />
        ),
      }}
    />
  ),
  play: async ({ canvas }) => {
    const region = (name: string) => within(canvas.getByRole('region', { name }))

    await expect(region('Stranded').getByRole('link', { name: 'Back to login' })).toHaveAttribute(
      'href',
      '/login',
    )

    await expect(region('LoggedOut').getByRole('link', { name: 'Back to login' })).toBeInTheDocument()
    await expect(region('LoggedOut').queryByRole('button', { name: 'Log out' })).not.toBeInTheDocument()
  },
}

export const Interactions: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
  args: {
    message:
      'Your sign-in worked, but the invite link has expired or is no longer valid. Ask your team admin for a new invitation.',
  },
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Log out' }))
    await expect(args.onLogout).toHaveBeenCalled()
  },
}
