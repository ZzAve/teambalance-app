import { createFileRoute, redirect } from '@tanstack/react-router'

/**
 * This stays as a thin redirect so existing links and bookmarks keep working, with `/account` as
 * the single source of truth.
 */
export const Route = createFileRoute('/t/$slug/profile/')({
  beforeLoad: () => {
    throw redirect({ to: '/account' })
  },
  component: () => null,
})
