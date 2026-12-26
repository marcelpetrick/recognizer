// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Marcel Petrick
//
// Turn coverage/coverage-summary.json and, when given, the Stryker JSON report into shields.io
// endpoint files (dist/badges/*.json). The Pages workflow runs it after the build, so the site
// serves the measured line and branch coverage and the mutation score of the deployed commit and
// the README badges read them. No commit back to master.
// Usage: node scripts/coverageBadges.mjs [summary.json] [outDir] [mutation.json]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import process from 'node:process'
import { mutationScore } from './mutationScore.mjs'

const [
  summaryPath = 'coverage/coverage-summary.json',
  outDir = 'dist/badges',
  mutationPath,
] = process.argv.slice(2)
const total = JSON.parse(readFileSync(summaryPath, 'utf8')).total

/** shields.io colour for a percentage: bright green at the gate, then two steps down to red. */
function colour(pct, [brightgreen, green, yellow]) {
  if (pct >= brightgreen) return 'brightgreen'
  if (pct >= green) return 'green'
  if (pct >= yellow) return 'yellow'
  return 'red'
}

function writeBadge(file, label, pct, steps) {
  const badge = {
    schemaVersion: 1,
    label,
    message: `${pct.toFixed(2)}%`,
    color: colour(pct, steps),
  }
  writeFileSync(join(outDir, file), `${JSON.stringify(badge)}\n`)
  console.log(`${label}: ${badge.message}`)
}

mkdirSync(outDir, { recursive: true })
const coverageSteps = [99, 95, 90]
writeBadge(
  'coverage-lines.json',
  'line coverage',
  total.lines.pct,
  coverageSteps,
)
writeBadge(
  'coverage-branches.json',
  'branch coverage',
  total.branches.pct,
  coverageSteps,
)
if (mutationPath) {
  const report = JSON.parse(readFileSync(mutationPath, 'utf8'))
  writeBadge(
    'mutation-score.json',
    'mutation score',
    mutationScore(report),
    [80, 70, 60],
  )
}
