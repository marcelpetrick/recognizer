// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Marcel Petrick
//
// Turn coverage/coverage-summary.json into shields.io endpoint files (dist/badges/*.json).
// The Pages workflow runs it after the build, so the site serves the measured line and branch
// coverage of the deployed commit and the README badges read them. No commit back to master.
// Usage: node scripts/coverageBadges.mjs [summary.json] [outDir]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import process from 'node:process'

const [summaryPath = 'coverage/coverage-summary.json', outDir = 'dist/badges'] =
  process.argv.slice(2)
const total = JSON.parse(readFileSync(summaryPath, 'utf8')).total

/** shields.io colour for a percentage: bright green at the 99 % gate, red below 90 %. */
function colour(pct) {
  if (pct >= 99) return 'brightgreen'
  if (pct >= 95) return 'green'
  if (pct >= 90) return 'yellow'
  return 'red'
}

mkdirSync(outDir, { recursive: true })
for (const [key, label] of [
  ['lines', 'line coverage'],
  ['branches', 'branch coverage'],
]) {
  const pct = total[key].pct
  const badge = {
    schemaVersion: 1,
    label,
    message: `${pct.toFixed(2)}%`,
    color: colour(pct),
  }
  writeFileSync(
    join(outDir, `coverage-${key}.json`),
    `${JSON.stringify(badge)}\n`,
  )
  console.log(`${label}: ${badge.message}`)
}
