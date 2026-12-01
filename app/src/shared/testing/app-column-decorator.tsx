import type { Decorator } from '@storybook/react-vite'
import { APP_COLUMN } from '@shared/ui/AppShellFrame'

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
