import type { ManifestOptions, VitePWAOptions } from 'vite-plugin-pwa'

const BACKGROUND = '#F8F6F0'

export const pwaManifest: Partial<ManifestOptions> = {
  id: '/',
  name: 'TeamBalance',
  short_name: 'TeamBalance',
  // One Dutch manifest (#464): read once at install time, before any user language is known.
  lang: 'nl',
  description: 'Aanwezigheid bij events en een gedeelde teampot voor sportteams.',
  start_url: '/',
  scope: '/',
  display: 'standalone',
  orientation: 'any',
  background_color: BACKGROUND,
  // Deliberately still the light value after F11 (dark mode), and not an oversight: the manifest is
  // read once at install time, so `theme_color`/`background_color` cannot follow a runtime theme the
  // way the <meta name="theme-color"> in index.html now does. The installed app therefore shows a
  // light splash/launch background even for a dark-mode user — a single frame before the shell
  // paints, at which point the meta tag takes over and the chrome goes dark. Chosen over a neutral
  // mid-grey that would look wrong in both themes rather than briefly wrong in one.
  theme_color: BACKGROUND,
  icons: [
    { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
    { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
    { src: 'pwa-384x384.png', sizes: '384x384', type: 'image/png' },
    { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
    { src: 'pwa-1024x1024.png', sizes: '1024x1024', type: 'image/png' },
    { src: 'maskable-icon-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
    { src: 'maskable-icon-384x384.png', sizes: '384x384', type: 'image/png', purpose: 'maskable' },
    { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    { src: 'maskable-icon-1024x1024.png', sizes: '1024x1024', type: 'image/png', purpose: 'maskable' },
  ],
  screenshots: [
    {
      src: 'screenshots/events-narrow.png',
      sizes: '780x1688',
      type: 'image/png',
      form_factor: 'narrow',
      label: 'Komende events en wie er komen',
    },
    {
      src: 'screenshots/events-wide.png',
      sizes: '2560x1600',
      type: 'image/png',
      form_factor: 'wide',
      label: 'Komende events en wie er komen',
    },
  ],
  shortcuts: [
    {
      name: 'Events',
      url: '/events',
      icons: [{ src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
    },
  ],
}

export const pwaWorkbox: VitePWAOptions['workbox'] = {
  globPatterns: ['**/*.{js,css,html,woff2,png,svg,ico}'],
  globIgnores: ['screenshots/**', 'ocr/**'],
  navigateFallback: '/index.html',
  navigateFallbackDenylist: [/^\/api\//],
  runtimeCaching: [
    {
      urlPattern: ({ url }) => url.pathname.startsWith('/api'),
      handler: 'NetworkOnly',
    },
  ],
  cleanupOutdatedCaches: true,
}
