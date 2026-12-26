import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import { VitePWA } from 'vite-plugin-pwa'

// Tests of plain logic: they need no browser environment. Creating jsdom takes
// longer than running them, and a mutation run repeats that for most mutants.
const logicTests = [
  'src/domain/**/*.test.ts',
  'src/i18n/**/*.test.ts',
  'src/feedback.test.ts',
]
// An aborted mutation run leaves a copy of the tests in .stryker-tmp.
const noUnitTests = ['e2e/**', 'node_modules/**', 'dist/**', '.stryker-tmp/**']

const { version } = JSON.parse(readFileSync('./package.json', 'utf-8'))

// Deployment targets that serve from a subpath (e.g. GitHub Pages) set
// PUBLIC_BASE_PATH at build time; local dev, preview, and e2e use the root.
export default defineConfig({
  base: process.env.PUBLIC_BASE_PATH ?? '/',
  define: {
    __APP_VERSION__: JSON.stringify(version),
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/icon-192.png', 'icons/icon-512.png'],
      manifest: {
        name: 'Recognizer',
        short_name: 'Recognizer',
        description:
          'A fast visual concentration game with one shared symbol per card pair.',
        theme_color: '#f6c64f',
        background_color: '#f7f1df',
        display: 'standalone',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,svg,woff2}'],
      },
    }),
  ],
  test: {
    globals: true,
    // The limit only stops a hanging test. A busy developer machine can need
    // more than the default 5 s for the first render of a test file.
    testTimeout: process.env.CI ? 5_000 : 30_000,
    projects: [
      // With one worker, as in a mutation run, projects run in the order of
      // their names. "logic" before "ui" lets the cheap tests fail first.
      {
        extends: true,
        test: {
          name: 'logic',
          environment: 'node',
          include: logicTests,
          exclude: noUnitTests,
          setupFiles: ['./src/test/setup.ts'],
        },
      },
      // Every other test file, so a new one can not be left out.
      {
        extends: true,
        test: {
          name: 'ui',
          environment: 'jsdom',
          exclude: [...noUnitTests, ...logicTests],
          setupFiles: ['./src/test/setup.ts', './src/test/setupDom.ts'],
        },
      },
    ],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/**/*.test.{ts,tsx}', 'src/test/**', 'src/vite-env.d.ts'],
      reporter: ['text-summary', 'json-summary', 'lcov', 'html'],
      reportsDirectory: 'coverage',
      // `npm test` fails below these values (also in CI).
      thresholds: { lines: 99, branches: 99, statements: 99, functions: 99 },
    },
  },
})
