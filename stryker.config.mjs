import { availableParallelism } from 'node:os'

/** @type {import('@stryker-mutator/api/core').PartialStrykerOptions} */
export default {
  testRunner: 'vitest',
  // Same scope as the coverage gate in vite.config.ts: all first-party
  // production code. Nothing else is excluded, data tables included.
  mutate: [
    'src/**/*.{ts,tsx}',
    '!src/**/*.test.{ts,tsx}',
    '!src/test/**',
    '!src/vite-env.d.ts',
  ],
  // Build output and reports are not needed to run the unit tests.
  ignorePatterns: [
    'dist',
    'coverage',
    'playwright-report',
    'test-results',
    'media',
  ],
  // One core stays free; never more than eight workers.
  concurrency: Math.min(8, Math.max(1, availableParallelism() - 1)),
  reporters: ['clear-text', 'progress', 'html', 'json'],
  htmlReporter: { fileName: 'reports/mutation/mutation.html' },
  jsonReporter: { fileName: 'reports/mutation/mutation.json' },
  // `npm run test:mutation` fails below `break` (also in CI). Survived and
  // uncovered mutants count against the score.
  thresholds: { high: 90, low: 80, break: 80 },
}
