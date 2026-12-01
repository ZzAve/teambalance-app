import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './e2e-real',
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:5173',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'setup', testMatch: /auth\.setup\.ts/ },
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], storageState: 'e2e-real/.auth/user.json' },
      dependencies: ['setup'],
      testIgnore: /demo\.spec/,
      teardown: 'demo',
    },
    // The demo build (VITE_DEMO) on its own port: only demo.spec.ts runs against it, so every other spec
    // keeps testing the prod build (login redirect, no banner). It runs after `chromium` because its reset step
    // drops the whole e2e database, including `team_test` and the sessions the other specs hold. It is `chromium`'s
    // teardown rather than a dependent: a dependent is skipped when any chromium test fails, a teardown still runs.
    {
      name: 'demo',
      use: { ...devices['Desktop Chrome'], baseURL: 'http://localhost:5174' },
      testMatch: /demo\.spec/,
    },
  ],
  webServer: [
    { command: 'npm run dev', url: 'http://localhost:5173', reuseExistingServer: !process.env.CI, timeout: 120_000 },
    {
      command: 'VITE_DEMO=true npm run dev -- --port 5174 --strictPort',
      url: 'http://localhost:5174',
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
  ],
})
