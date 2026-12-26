// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Marcel Petrick
//
// Merge the mutation reports of all shards (stryker.config.mjs) into one and apply the gate to the
// whole repository. It fails when a shard is missing or has no valid mutants, when a production
// file is missing, in two shards or outside the scope, and when the score is below
// thresholds.break. The merged report has no test details (test ids are only valid within one
// shard); the reports of the shards keep them.
// Usage: node scripts/mergeMutationReports.mjs [shardDir] [merged.json]
//   <shardDir>/mutation-shard-<name>/mutation.json is the report of one shard.
import { globSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, matchesGlob } from 'node:path'
import process from 'node:process'
import config, { shardNames } from '../stryker.config.mjs'
import { mutationScore } from './mutationScore.mjs'

if (process.env.MUTATION_SHARD) {
  throw new Error('Unset MUTATION_SHARD: the gate is for the whole repository')
}
const [
  shardDir = 'reports/mutation-shards',
  outPath = 'reports/mutation/mutation.json',
] = process.argv.slice(2)

const included = config.mutate.filter((pattern) => !pattern.startsWith('!'))
const excluded = config.mutate
  .filter((pattern) => pattern.startsWith('!'))
  .map((pattern) => pattern.slice(1))
const expected = globSync(included)
  .map((file) => file.replaceAll('\\', '/'))
  .filter((file) => !excluded.some((pattern) => matchesGlob(file, pattern)))

const errors = []
const files = {}
const shardOf = {}
let schemaVersion
for (const shard of shardNames) {
  const path = join(shardDir, `mutation-shard-${shard}`, 'mutation.json')
  try {
    const report = JSON.parse(readFileSync(path, 'utf8'))
    console.log(`-- ${shard}: ${Object.keys(report.files).length} files`)
    const score = mutationScore(report)
    console.log(`mutation score: ${score.toFixed(2)}%`)
    schemaVersion = report.schemaVersion
    for (const [file, { language, source, mutants }] of Object.entries(
      report.files,
    )) {
      if (files[file]) {
        errors.push(`${file} is in the shards ${shardOf[file]} and ${shard}`)
        continue
      }
      shardOf[file] = shard
      files[file] = {
        language,
        source,
        mutants: mutants.map((mutant) => ({
          ...mutant,
          id: `${shard}-${mutant.id}`,
          coveredBy: undefined,
          killedBy: undefined,
        })),
      }
    }
  } catch (error) {
    errors.push(`Shard ${shard}: ${error.message}`)
  }
}
for (const file of expected) {
  // A file without any mutant (for example only types) is not in a report either. There is none
  // today; do not guess here, because a lost file looks the same.
  if (!files[file]) errors.push(`${file} is in no shard report`)
}
for (const file of Object.keys(files)) {
  if (!expected.includes(file)) errors.push(`${file} is not in the scope`)
}

if (errors.length > 0) {
  for (const error of errors) console.error(`ERROR: ${error}`)
  process.exit(1)
}

const { thresholds } = config
mkdirSync(dirname(outPath), { recursive: true })
writeFileSync(outPath, JSON.stringify({ schemaVersion, thresholds, files }))
console.log(`-- all ${shardNames.length} shards: ${expected.length} files`)
const score = mutationScore({ files })
// The negation also rejects a missing threshold.
if (!(score >= thresholds.break)) {
  console.error(
    `ERROR: mutation score ${score.toFixed(2)}% is below ${thresholds.break}%`,
  )
  process.exit(1)
}
console.log(
  `mutation score ${score.toFixed(2)}%, required ${thresholds.break}%`,
)
