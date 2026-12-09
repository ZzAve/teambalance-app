import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, within } from 'storybook/test'
import { Link } from '@tanstack/react-router'
import { withRouter } from '@shared/testing/router-decorator'
import { Stack } from '@shared/testing/stack'
import { Button } from '@shared/ui/button'
import { QueryErrorState } from './QueryErrorState'

const meta = {
  title: 'shared/ui/QueryErrorState',
  component: QueryErrorState,
  decorators: [withRouter],
} satisfies Meta<typeof QueryErrorState>

export default meta

type Story = StoryObj<typeof meta>

export const Gallery: Story = {
  // Unused by render below — Stack supplies each instance's own props — but required to satisfy
  // the story's prop contract (title/onRetry are required on QueryErrorState).
  args: { title: "Couldn't load this event", onRetry: fn() },
  render: () => (
    <Stack
      items={{
        Default: (
          <QueryErrorState
            title="Couldn't load this event"
            description="Something went wrong on our end."
            onRetry={fn()}
          />
        ),
        WithBackAction: (
          <QueryErrorState title="Couldn't load this event" onRetry={fn()}>
            <Button asChild variant="ghost">
              <Link to="/">Back to events</Link>
            </Button>
          </QueryErrorState>
        ),
        Inline: (
          <QueryErrorState inline title="Couldn't load your passkeys." onRetry={fn()} />
        ),
      }}
    />
  ),
  play: async ({ canvas }) => {
    const region = (name: string) => within(canvas.getByRole('region', { name }))

    await expect(region('Default').getByText("Couldn't load this event")).toBeInTheDocument()

    await expect(region('WithBackAction').getByRole('button', { name: /retry/i })).toBeInTheDocument()
    await expect(
      region('WithBackAction').getByRole('link', { name: /back to events/i }),
    ).toBeInTheDocument()

    await expect(region('Inline').getByRole('alert')).toHaveTextContent("Couldn't load your passkeys.")
    await expect(region('Inline').getByRole('button', { name: 'Retry' })).toBeInTheDocument()
  },
}

export const Interactions: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
  args: {
    title: "Couldn't load this event",
    description: 'Something went wrong on our end.',
    onRetry: fn(),
  },
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(canvas.getByRole('button', { name: /retry/i }))
    await expect(args.onRetry).toHaveBeenCalled()
  },
}
