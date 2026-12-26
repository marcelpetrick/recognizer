import { availableParallelism } from 'node:os'
import process from 'node:process'

// Same scope as the coverage gate in vite.config.ts: all first-party
// production code. Nothing else is excluded, data tables included.
const scope = [
  'src/**/*.{ts,tsx}',
  '!src/**/*.test.{ts,tsx}',
  '!src/test/**',
  '!src/vite-env.d.ts',
]

// CI runs one job per shard (MUTATION_SHARD) and checks the merged result with
// scripts/mergeMutationReports.mjs. "rest" takes every file that no other shard
// names, so new files are included. The matrix in ci.yml lists the same names.
const namedShards = {
  app: ['src/App.tsx'],
  views: ['src/main.tsx', 'src/views/**', 'src/components/**'],
  texts: ['src/i18n/**'],
  storage: ['src/domain/storage.ts'],
  game: ['src/domain/game.ts', 'src/domain/timer.ts'],
}
export const shardNames = [...Object.keys(namedShards), 'rest']

const shard = process.env.MUTATION_SHARD
if (shard && !shardNames.includes(shard)) {
  throw new Error(`Unknown MUTATION_SHARD: ${shard}`)
}

function filesToMutate() {
  if (!shard) return scope
  const exclusions = scope.filter((pattern) => pattern.startsWith('!'))
  if (shard !== 'rest') return [...namedShards[shard], ...exclusions]
  const elsewhere = Object.values(namedShards).flat()
  return [...scope, ...elsewhere.map((pattern) => `!${pattern}`)]
}

/** @type {import('@stryker-mutator/api/core').PartialStrykerOptions} */
export default {
  testRunner: 'vitest',
  mutate: filesToMutate(),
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
  // uncovered mutants count against the score. The gate is for the whole
  // repository, so a single shard has none: the merge applies it.
  thresholds: { high: 90, low: 80, break: shard ? null : 80 },
}
