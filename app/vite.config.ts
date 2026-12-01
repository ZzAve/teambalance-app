import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { TanStackRouterVite } from '@tanstack/router-plugin/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { viteStaticCopy } from 'vite-plugin-static-copy'
import { resolve } from 'path'
import { pwaManifest, pwaWorkbox } from './src/app/pwa/manifest.ts'

export default defineConfig({
  plugins: [
    TanStackRouterVite({
      routesDirectory: './src/routes',
      generatedRouteTree: './src/routeTree.gen.ts',
      // Split route components into lazy chunks for the browser build. Off under Vitest: there a
      // split component is a dynamic import transformed cold mid-test, which the router render
      // tests (auth-gate, verify-flow) would otherwise wait out against vitest's testTimeout.
      autoCodeSplitting: !process.env.VITEST,
    }),
    react(),
    tailwindcss(),
    viteStaticCopy({
      targets: [
        'node_modules/tesseract.js/dist/worker.min.js',
        'node_modules/tesseract.js-core/tesseract-core*-lstm.wasm.js',
        'node_modules/@tesseract.js-data/{nld,eng}/4.0.0_best_int/*.traineddata.gz',
      ].map((src) => ({ src, dest: 'ocr', rename: { stripBase: true } })),
    }),
    VitePWA({
      registerType: 'prompt',
      injectRegister: null,
      manifest: pwaManifest,
      workbox: pwaWorkbox,
    }),
  ],
  build: {
    sourcemap: process.env.BUGSINK_SOURCEMAPS === 'true' ? 'hidden' : false,
  },
  resolve: {
    alias: {
      '@app': resolve(import.meta.dirname, 'src/app'),
      '@pages': resolve(import.meta.dirname, 'src/pages'),
      '@widgets': resolve(import.meta.dirname, 'src/widgets'),
      '@features': resolve(import.meta.dirname, 'src/features'),
      '@entities': resolve(import.meta.dirname, 'src/entities'),
      '@shared': resolve(import.meta.dirname, 'src/shared'),
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:8080',
        changeOrigin: true,
      },
      '/webauthn': {
        target: 'http://localhost:8080',
        changeOrigin: true,
      },
      '/login/webauthn': {
        target: 'http://localhost:8080',
        changeOrigin: true,
      },
      '/internal/e2e': {
        target: 'http://localhost:8080',
        changeOrigin: true,
      },
    },
  },
})
