import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import { VitePWA } from 'vite-plugin-pwa'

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
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    // An aborted mutation run leaves a copy of the tests in .stryker-tmp.
    exclude: ['e2e/**', 'node_modules/**', 'dist/**', '.stryker-tmp/**'],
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
