import type { Preview } from '@storybook/react-vite'
import '../src/app/styles/global.css'
import { i18n } from '../src/shared/i18n/i18n'
import { allModes, VIEWPORTS } from './modes'
import { routerLoader } from '../src/shared/testing/router-decorator'

const preview: Preview = {
  loaders: [routerLoader],

  parameters: {
    controls: {
      matchers: {
        color: /(background|color)$/i,
        date: /Date$/i,
      },
    },

    viewport: {
      options: Object.fromEntries(
        Object.entries(VIEWPORTS).map(([key, { width, height, type }]) => [
          key,
          { name: `${key} (${width}px)`, type, styles: { width: `${width}px`, height: `${height}px` } },
        ]),
      ),
    },

    chromatic: { modes: { xs: allModes.xs } },
  },

  globalTypes: {
    theme: {
      description: 'Render the light or the dark token layer',
      toolbar: {
        title: 'Theme',
        icon: 'contrast',
        items: [
          { value: 'light', icon: 'sun', title: 'Light' },
          { value: 'dark', icon: 'moon', title: 'Dark' },
        ],
        dynamicTitle: true,
      },
    },
    locale: {
      description: 'Render the UI in English or Dutch',
      toolbar: {
        title: 'Language',
        icon: 'globe',
        items: [
          { value: 'en', title: 'English' },
          { value: 'nl', title: 'Nederlands' },
        ],
        dynamicTitle: true,
      },
    },
  },
  initialGlobals: { theme: 'light', locale: 'en', viewport: { value: 'xs', isRotated: false } },
  decorators: [
    (Story, context) => {
      document.documentElement.classList.toggle('dark', context.globals.theme === 'dark')
      void i18n.changeLanguage(context.globals.locale ?? 'en')
      return Story()
    },
  ],
}

export default preview
