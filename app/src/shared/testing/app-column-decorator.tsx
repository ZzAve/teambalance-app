import type { Decorator } from '@storybook/react-vite'
import { APP_COLUMN } from '@shared/ui/AppShellFrame'

/**
 * Spread `appColumn` into the meta rather than listing the decorator alone: it also switches the
 * story to Storybook's `fullscreen` layout, dropping the preview's own 1rem root padding so the
 * column's edge padding is the only one — the same 16px the app's main column has, not 32.
 */
const withAppColumn: Decorator = (Story) => (
  <div className={`${APP_COLUMN} py-4`}>
    <Story />
  </div>
)

export const appColumn = {
  decorators: [withAppColumn] as Decorator[],
  parameters: { layout: 'fullscreen' },
}

const withDialogContent: Decorator = (Story) => (
  <div className="mx-auto w-full max-w-lg p-6">
    <Story />
  </div>
)

export const appDialog = {
  decorators: [withDialogContent] as Decorator[],
  parameters: { layout: 'fullscreen' },
}
