import { createFileRoute, redirect } from '@tanstack/react-router'

export const Route = createFileRoute('/t/$slug/profile/')({
  beforeLoad: () => {
    throw redirect({ to: '/account' })
  },
  component: () => null,
})
