import { existsSync } from 'node:fs'
import { defineConfig, devices } from '@playwright/test'

// E2E_REUSE_BUILD=1 tests the existing dist instead of building again. Set it
// only directly after a successful build of the same tree, as localPipeline.sh
// does.
const reuseBuild = process.env.E2E_REUSE_BUILD === '1'
if (reuseBuild && !existsSync('dist/index.html')) {
  // vite preview would start anyway, answer 404 and use up the timeout below.
  throw new Error('E2E_REUSE_BUILD=1 needs a production build in dist/')
}

const preview = 'npm run preview -- --host 127.0.0.1 --port 4173'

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
    command: reuseBuild ? preview : `npm run build && ${preview}`,
    url: 'http://127.0.0.1:4173',
    // The command includes a full production build, which can take longer than
    // the default 60 s on a busy machine. Test timeouts are not affected.
    timeout: 240_000,
    reuseExistingServer: !process.env.CI,
  },
})
