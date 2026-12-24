import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  use: {
    baseURL: 'http://127.0.0.1:4173',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    {
      name: 'mobile',
      use: { ...devices['iPhone 13'], browserName: 'chromium' },
    },
  ],
  webServer: {
    // Test the real production artifact (including the service worker),
    // not the dev server: build fresh, then serve dist via vite preview.
    command: 'npm run build && npm run preview -- --host 127.0.0.1 --port 4173',
    url: 'http://127.0.0.1:4173',
    // The command includes a full production build, which can take longer than
    // the default 60 s on a busy machine. Test timeouts are not affected.
    timeout: 240_000,
    reuseExistingServer: !process.env.CI,
  },
})
