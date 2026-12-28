import { useState, type ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, within } from 'storybook/test'
import { authMeQueryOptions, type AuthenticatedUser } from '@shared/api/auth'
import { authenticatedUser } from '@shared/testing/auth-decorator'
import { withRouter } from '@shared/testing/router-decorator'
import { Stack } from '@shared/testing/stack'
import { MemberRoster } from './MemberRoster'

// The container, for the one thing the View cannot prove: who is given the "+ Add" face. The queries are already
// answered, so there is no network.
function SignedInAs({ role, children }: { role: AuthenticatedUser['role']; children: ReactNode }) {
  const [client] = useState(() => {
    const queries = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } })
    queries.setQueryData(authMeQueryOptions.queryKey, { ...authenticatedUser(undefined), role } as AuthenticatedUser)
    queries.setQueryData(['members'], [])
    return queries
  })
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}

const meta = {
  title: 'features/manage-members/MemberRoster',
  component: MemberRoster,
  decorators: [withRouter],
  parameters: { router: { initialEntries: ['/t/setpoint-vt/team'] } },
} satisfies Meta<typeof MemberRoster>

export default meta

type Story = StoryObj<typeof meta>

export const Interactions: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
  render: () => (
    <Stack
      items={{
        Admin: (
          <SignedInAs role="ADMIN">
            <MemberRoster />
          </SignedInAs>
        ),
        Member: (
          <SignedInAs role="USER">
            <MemberRoster />
          </SignedInAs>
        ),
      }}
    />
  ),
  play: async ({ canvas }) => {
    const region = (name: string) => within(canvas.getByRole('region', { name }))
    await expect(region('Admin').getByRole('button', { name: 'Add' })).toBeInTheDocument()
    await expect(region('Member').queryByRole('button', { name: 'Add' })).not.toBeInTheDocument()
  },
}
