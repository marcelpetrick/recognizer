import {
  clearGameData,
  defaultGameData,
  loadGameData,
  parseGameData,
  saveGameData,
  storageKey,
} from './storage'
import type { StorageLike } from './storage'
import { emptyRankings } from './rankings'

function createMemoryStorage(): Storage {
  const data = new Map<string, string>()
  return {
    get length() {
      return data.size
    },
    clear: () => data.clear(),
    getItem: (key) => data.get(key) ?? null,
    key: (index) => [...data.keys()][index] ?? null,
    removeItem: (key) => data.delete(key),
    setItem: (key, value) => data.set(key, value),
  }
}

describe('local game storage', () => {
  it('round-trips validated data', () => {
    const storage = createMemoryStorage()
    const data = {
      ...defaultGameData(),
      preferences: { ...defaultGameData().preferences, playerName: 'Mia' },
      nextInsertionOrder: 3,
    }

    expect(saveGameData(storage, data)).toBe(true)
    expect(loadGameData(storage)).toEqual(data)
  })

  it('recovers from malformed data and storage failures', () => {
    const storage = createMemoryStorage()
    storage.setItem(storageKey, '{not valid json')
    expect(loadGameData(storage)).toEqual(defaultGameData())

    const failingStorage = {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => {
        throw new Error('blocked')
      },
      removeItem: () => {
        throw new Error('blocked')
      },
    }
    expect(loadGameData(failingStorage)).toEqual(defaultGameData())
    expect(saveGameData(failingStorage, defaultGameData())).toBe(false)
    expect(clearGameData(failingStorage)).toBe(false)
  })

  it('clears saved data', () => {
    const storage = createMemoryStorage()
    saveGameData(storage, defaultGameData())
    expect(clearGameData(storage)).toBe(true)
    expect(storage.getItem(storageKey)).toBeNull()
  })

  it('migrates legacy v1 data to the current version, defaulting language to English', () => {
    const storage = createMemoryStorage()
    const rankings = emptyRankings()
    rankings[10] = [
      {
        id: 'a',
        playerName: 'Mia',
        challengeSize: 10,
        elapsedMs: 4200,
        completedAt: 1000,
        insertionOrder: 0,
      },
    ]
    const legacyData = {
      version: 1,
      preferences: {
        playerName: 'Mia',
        challengeSize: 10,
        soundEnabled: true,
        reducedMotion: false,
      },
      rankings,
      nextInsertionOrder: 1,
    }
    storage.setItem(storageKey, JSON.stringify(legacyData))

    const loaded = loadGameData(storage)
    expect(loaded.version).toBe(2)
    expect(loaded.preferences).toEqual({
      playerName: 'Mia',
      challengeSize: 10,
      soundEnabled: true,
      reducedMotion: false,
      language: 'en',
    })
    expect(loaded.rankings).toEqual(rankings)
    expect(loaded.nextInsertionOrder).toBe(1)
  })

  it('repairs a current-version payload with a missing or invalid language instead of discarding it', () => {
    const storage = createMemoryStorage()
    const rankings = emptyRankings()
    rankings[20] = [
      {
        id: 'b',
        playerName: 'Theo',
        challengeSize: 20,
        elapsedMs: 9000,
        completedAt: 2000,
        insertionOrder: 0,
      },
    ]
    const corruptedData = {
      version: 2,
      preferences: {
        playerName: 'Theo',
        challengeSize: 20,
        soundEnabled: false,
        reducedMotion: true,
        language: 'not-a-real-language',
      },
      rankings,
      nextInsertionOrder: 1,
    }
    storage.setItem(storageKey, JSON.stringify(corruptedData))

    const loaded = loadGameData(storage)
    expect(loaded.preferences.language).toBe('en')
    expect(loaded.preferences.playerName).toBe('Theo')
    expect(loaded.rankings).toEqual(rankings)
    expect(loaded.nextInsertionOrder).toBe(1)
  })
})

describe('stored data validation', () => {
  const valid = () =>
    JSON.parse(JSON.stringify(defaultGameData())) as Record<string, unknown>

  it('accepts the default data and repairs an unknown language', () => {
    const data = valid()
    ;(data.preferences as Record<string, unknown>).language = 'xx'
    expect(parseGameData(data)?.preferences.language).toBe('en')
  })

  it.each([
    ['null', null],
    ['a number', 7],
    ['missing rankings', { ...valid(), rankings: undefined }],
    ['rankings that are not an object', { ...valid(), rankings: 'x' }],
    [
      'a tier that is not a list',
      { ...valid(), rankings: { ...emptyRankings(), 10: 'x' } },
    ],
    [
      'a ranking entry that is null',
      { ...valid(), rankings: { ...emptyRankings(), 10: [null] } },
    ],
    [
      'a ranking entry without numbers',
      { ...valid(), rankings: { ...emptyRankings(), 10: [{ id: 'a' }] } },
    ],
    ['a negative insertion counter', { ...valid(), nextInsertionOrder: -1 }],
    ['an unknown version', { ...valid(), version: 99 }],
    ['preferences that are null', { ...valid(), preferences: null }],
    [
      'preferences with a wrong type',
      {
        ...valid(),
        preferences: { ...defaultGameData().preferences, soundEnabled: 'yes' },
      },
    ],
  ])('rejects %s', (_name, value) => {
    expect(parseGameData(value)).toBeUndefined()
  })

  it('sorts equal times by insertion order and keeps each entry in its own tier', () => {
    const entry = (
      id: string,
      elapsedMs: number,
      insertionOrder: number,
      challengeSize = 10,
    ) => ({
      id,
      playerName: id,
      elapsedMs,
      completedAt: 1,
      insertionOrder,
      challengeSize,
    })
    const data = {
      ...valid(),
      rankings: {
        ...emptyRankings(),
        10: [entry('b', 5, 2), entry('a', 5, 1), entry('c', 4, 3, 20)],
      },
    }
    expect(parseGameData(data)?.rankings[10].map((e) => e.id)).toEqual([
      'a',
      'b',
    ])
  })
})

describe('storage failures', () => {
  const failing: StorageLike = {
    getItem: () => {
      throw new Error('denied')
    },
    setItem: () => {
      throw new Error('quota')
    },
    removeItem: () => {
      throw new Error('denied')
    },
  }

  it('uses defaults and reports failure without storage or when storage throws', () => {
    expect(loadGameData()).toEqual(defaultGameData())
    expect(loadGameData(failing)).toEqual(defaultGameData())
    expect(saveGameData(undefined, defaultGameData())).toBe(false)
    expect(saveGameData(failing, defaultGameData())).toBe(false)
    expect(clearGameData()).toBe(false)
    expect(clearGameData(failing)).toBe(false)
  })

  it('falls back to defaults for invalid stored JSON content', () => {
    const storage = createMemoryStorage()
    storage.setItem(storageKey, JSON.stringify({ version: 2 }))
    expect(loadGameData(storage)).toEqual(defaultGameData())
  })
})
