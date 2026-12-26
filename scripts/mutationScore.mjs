// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Marcel Petrick
//
// The mutation score of a Stryker JSON report, for the merged gate and the README badge.

/** Mutation score as Stryker's gate counts it: timeouts are detected, uncovered mutants are not. */
export function mutationScore(report) {
  const count = {}
  for (const { mutants } of Object.values(report.files)) {
    for (const { status } of mutants) count[status] = (count[status] ?? 0) + 1
  }
  const { Killed = 0, Timeout = 0, Survived = 0, NoCoverage = 0 } = count
  const valid = Killed + Timeout + Survived + NoCoverage
  if (valid === 0) throw new Error('The mutation report has no valid mutants')
  console.log(`mutants: ${JSON.stringify(count)}`)
  console.log(
    `mutation score without timeouts: ${((Killed / valid) * 100).toFixed(2)}%`,
  )
  return ((Killed + Timeout) / valid) * 100
}
