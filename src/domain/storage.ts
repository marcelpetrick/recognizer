import { emptyRankings, rankingLimit, type TieredRankings } from './rankings'
import {
  challengeSizes,
  isChallengeSize,
  isLanguage,
  type Preferences,
  type RankingEntry,
} from './types'

export const storageKey = 'recognizer-game:v1'

export const currentVersion = 2

export interface StorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

export interface StoredGameData {
  readonly version: typeof currentVersion
  readonly preferences: Preferences
  readonly rankings: TieredRankings
  readonly nextInsertionOrder: number
}

export const defaultPreferences: Preferences = {
  playerName: '',
  challengeSize: 10,
  soundEnabled: false,
  reducedMotion: false,
  language: 'en',
}

export function defaultGameData(): StoredGameData {
  return {
    version: currentVersion,
    preferences: defaultPreferences,
    rankings: emptyRankings(),
    nextInsertionOrder: 0,
  }
}

function isRankingEntry(value: unknown): value is RankingEntry {
  if (!value || typeof value !== 'object') {
    return false
  }
  const entry = value as Record<string, unknown>
  return (
    typeof entry.id === 'string' &&
    typeof entry.playerName === 'string' &&
    typeof entry.elapsedMs === 'number' &&
    Number.isFinite(entry.elapsedMs) &&
    typeof entry.completedAt === 'number' &&
    Number.isFinite(entry.completedAt) &&
    typeof entry.insertionOrder === 'number' &&
    Number.isFinite(entry.insertionOrder) &&
    typeof entry.challengeSize === 'number' &&
    isChallengeSize(entry.challengeSize)
  )
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object'
    ? (value as Record<string, unknown>)
    : {}
}

/** Keeps every valid setting and replaces only the invalid ones. */
function repairPreferences(value: unknown): Preferences {
  const { playerName, challengeSize, soundEnabled, reducedMotion, language } =
    asRecord(value)
  return {
    playerName:
      typeof playerName === 'string'
        ? playerName
        : defaultPreferences.playerName,
    challengeSize:
      typeof challengeSize === 'number' && isChallengeSize(challengeSize)
        ? challengeSize
        : defaultPreferences.challengeSize,
    soundEnabled:
      typeof soundEnabled === 'boolean'
        ? soundEnabled
        : defaultPreferences.soundEnabled,
    reducedMotion:
      typeof reducedMotion === 'boolean'
        ? reducedMotion
        : defaultPreferences.reducedMotion,
    // Added in v2, so it is also missing from every v1 payload.
    language: isLanguage(language) ? language : defaultPreferences.language,
  }
}

/** Keeps every valid entry, filed under the challenge size it was played at. */
function repairRankings(value: unknown): TieredRankings {
  const entries = Object.values(asRecord(value))
    .flatMap((tier): unknown[] => (Array.isArray(tier) ? tier : []))
    .filter(isRankingEntry)
  const rankings = emptyRankings()
  for (const tier of challengeSizes) {
    rankings[tier] = entries
      .filter((entry) => entry.challengeSize === tier)
      .sort(
        (first, second) =>
          first.elapsedMs - second.elapsedMs ||
          first.insertionOrder - second.insertionOrder,
      )
      .slice(0, rankingLimit)
  }
  return rankings
}

/** The counter must stay above every kept entry, or a later tie would win. */
function repairInsertionOrder(
  value: unknown,
  rankings: TieredRankings,
): number {
  const stored =
    typeof value === 'number' && Number.isSafeInteger(value) ? value : 0
  const used = challengeSizes
    .flatMap((tier) => rankings[tier].map((entry) => entry.insertionOrder))
    .filter(Number.isSafeInteger)
  return Math.max(0, stored, ...used.map((order) => order + 1))
}

const supportedVersions: readonly unknown[] = [1, currentVersion]

/**
 * Repairs a payload of a supported version (all share one base shape).
 * Returns undefined only when the payload cannot be interpreted at all.
 */
export function parseGameData(value: unknown): StoredGameData | undefined {
  const data = asRecord(value)
  if (!supportedVersions.includes(data.version)) {
    return undefined
  }
  const rankings = repairRankings(data.rankings)
  return {
    version: currentVersion,
    preferences: repairPreferences(data.preferences),
    rankings,
    nextInsertionOrder: repairInsertionOrder(data.nextInsertionOrder, rankings),
  }
}

export function loadGameData(storage?: StorageLike): StoredGameData {
  if (!storage) {
    return defaultGameData()
  }
  try {
    const raw = storage.getItem(storageKey)
    return raw
      ? (parseGameData(JSON.parse(raw)) ?? defaultGameData())
      : defaultGameData()
  } catch {
    return defaultGameData()
  }
}

export function saveGameData(
  storage: StorageLike | undefined,
  data: StoredGameData,
): boolean {
  if (!storage) {
    return false
  }
  try {
    storage.setItem(storageKey, JSON.stringify(data))
    return true
  } catch {
    return false
  }
}

export function clearGameData(storage?: StorageLike): boolean {
  if (!storage) {
    return false
  }
  try {
    storage.removeItem(storageKey)
    return true
  } catch {
    return false
  }
}
