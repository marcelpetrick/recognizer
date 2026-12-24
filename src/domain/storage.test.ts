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
  it('starts with silent, unnamed 10-card games in English', () => {
    expect(defaultGameData()).toEqual({
      version: 2,
      preferences: {
        playerName: '',
        challengeSize: 10,
        soundEnabled: false,
        reducedMotion: false,
        language: 'en',
      },
      rankings: { 10: [], 20: [], 50: [] },
      nextInsertionOrder: 0,
    })
  })

  it('keeps using the key under which players already have data', () => {
    const storage = createMemoryStorage()
    saveGameData(storage, defaultGameData())

    expect(storage.key(0)).toBe('recognizer-game:v1')
    expect(storage.length).toBe(1)
  })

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
  const preferences = {
    playerName: 'Mia',
    challengeSize: 20,
    soundEnabled: true,
    reducedMotion: true,
    language: 'de',
  }
  const rankings = {
    10: [entry('a', 5, 0)],
    20: [entry('b', 6, 1, 20)],
    50: [entry('c', 7, 2, 50)],
  }
  const played = () => ({
    version: 2,
    preferences,
    rankings,
    nextInsertionOrder: 3,
  })

  it.each([
    ['null', null],
    ['a number', 7],
    ['a missing version', { ...played(), version: undefined }],
    ['an unknown newer version', { ...played(), version: 99 }],
  ])('rejects %s', (_name, value) => {
    expect(parseGameData(value)).toBeUndefined()
  })

  it.each([
    ['playerName', 7, ''],
    ['challengeSize', 30, 10],
    ['challengeSize', '20', 10],
    ['soundEnabled', 'yes', false],
    ['reducedMotion', null, false],
    ['language', 'xx', 'en'],
  ])('replaces only the invalid setting %s = %j', (key, value, repaired) => {
    expect(
      parseGameData({
        ...played(),
        preferences: { ...preferences, [key]: value },
      }),
    ).toEqual({ ...played(), preferences: { ...preferences, [key]: repaired } })
  })

  it('keeps the rankings when the preferences are missing', () => {
    expect(parseGameData({ ...played(), preferences: null })).toEqual({
      ...played(),
      preferences: defaultGameData().preferences,
    })
  })

  it.each([
    ['null', null],
    ['incomplete', { id: 'x' }],
    ['without a finite time', { ...entry('x', 1, 9), elapsedMs: null }],
    // JSON.parse turns an oversized number such as 1e999 into Infinity.
    ['endless', { ...entry('x', 1, 9), elapsedMs: Infinity }],
    ['without an id', { ...entry('x', 1, 9), id: 7 }],
    ['without a player name', { ...entry('x', 1, 9), playerName: null }],
    ['without a date', { ...entry('x', 1, 9), completedAt: '1' }],
    ['of an endless date', { ...entry('x', 1, 9), completedAt: Infinity }],
    ['without an order', { ...entry('x', 1, 9), insertionOrder: '9' }],
    ['of an endless order', { ...entry('x', 1, 9), insertionOrder: Infinity }],
    ['of an unknown challenge size', entry('x', 1, 9, 30)],
  ])('drops only a ranking entry that is %s', (_name, broken) => {
    expect(
      parseGameData({
        ...played(),
        rankings: { ...rankings, 10: [broken, ...rankings[10]] },
      }),
    ).toEqual(played())
  })

  it.each([
    ['missing', undefined],
    ['not a list', 'x'],
  ])('keeps the other tiers when one is %s', (_name, tier) => {
    expect(
      parseGameData({ ...played(), rankings: { ...rankings, 50: tier } }),
    ).toEqual({ ...played(), rankings: { ...rankings, 50: [] } })
  })

  it('ignores an unknown tier', () => {
    expect(
      parseGameData({
        ...played(),
        rankings: { ...rankings, 30: [entry('x', 1, 9, 30)] },
      }),
    ).toEqual(played())
  })

  it.each([
    ['missing', undefined],
    ['not an object', 'x'],
  ])('keeps the preferences when the rankings are %s', (_name, value) => {
    expect(parseGameData({ ...played(), rankings: value })).toEqual({
      ...played(),
      rankings: emptyRankings(),
    })
  })

  it.each([undefined, 'x', -1, 1.5, 0])(
    'raises the insertion counter %j above every kept entry',
    (nextInsertionOrder) => {
      expect(parseGameData({ ...played(), nextInsertionOrder })).toEqual(
        played(),
      )
    },
  )

  it('keeps an insertion counter that is already higher', () => {
    expect(
      parseGameData({ ...played(), nextInsertionOrder: 12 })
        ?.nextInsertionOrder,
    ).toBe(12)
  })

  it('never starts the insertion counter below zero', () => {
    expect(
      parseGameData({ version: 2, nextInsertionOrder: -5 })?.nextInsertionOrder,
    ).toBe(0)
  })

  it('keeps the insertion counter whole next to a fractional entry', () => {
    expect(
      parseGameData({
        ...played(),
        rankings: { ...rankings, 10: [entry('a', 5, 7.5)] },
      })?.nextInsertionOrder,
    ).toBe(3)
  })

  it('restores the order by time and keeps the best ten', () => {
    const times = [9, 3, 12, 1, 7, 5, 11, 2, 8, 4, 10, 6]
    const parsed = parseGameData({
      ...played(),
      rankings: {
        ...rankings,
        10: times.map((time, order) => entry(`t${time}`, time, order)),
      },
    })

    expect(parsed?.rankings[10].map((e) => e.elapsedMs)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10,
    ])
  })

  it('sorts equal times by insertion order and files each entry under its own tier', () => {
    const parsed = parseGameData({
      ...played(),
      rankings: {
        ...emptyRankings(),
        10: [entry('b', 5, 2), entry('a', 5, 1), entry('c', 4, 3, 20)],
      },
    })
    expect(parsed?.rankings[10].map((e) => e.id)).toEqual(['a', 'b'])
    expect(parsed?.rankings[20].map((e) => e.id)).toEqual(['c'])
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

describe('unreadable stored data', () => {
  const invalidJson = '{"version":2,"rankings":{"10":['
  const newer = JSON.stringify({ ...defaultGameData(), version: 3 })

  it.each([
    ['invalid JSON', invalidJson],
    ['a newer version', newer],
  ])('backs up %s before saving over it', (_name, raw) => {
    const storage = createMemoryStorage()
    storage.setItem(storageKey, raw)

    expect(loadGameData(storage)).toEqual(defaultGameData())
    expect(saveGameData(storage, defaultGameData())).toBe(true)
    expect(saveGameData(storage, defaultGameData())).toBe(true)

    expect(storage.getItem(`${storageKey}:backup-1`)).toBe(raw)
    expect(loadGameData(storage)).toEqual(defaultGameData())
    expect(storage.length).toBe(2)
  })

  it.each([
    ['no data', undefined],
    ['current data', JSON.stringify(defaultGameData())],
    ['version 1 data', JSON.stringify({ ...defaultGameData(), version: 1 })],
  ])('makes no backup of %s', (_name, raw) => {
    const storage = createMemoryStorage()
    if (raw !== undefined) storage.setItem(storageKey, raw)

    expect(saveGameData(storage, defaultGameData())).toBe(true)
    expect(storage.length).toBe(1)
  })

  it('keeps earlier backups and clears all of them with the game data', () => {
    const storage = createMemoryStorage()
    for (const raw of [invalidJson, newer]) {
      storage.setItem(storageKey, raw)
      saveGameData(storage, defaultGameData())
    }
    expect(storage.getItem(`${storageKey}:backup-1`)).toBe(invalidJson)
    expect(storage.getItem(`${storageKey}:backup-2`)).toBe(newer)

    expect(clearGameData(storage)).toBe(true)
    expect(storage.length).toBe(0)
  })

  it('backs up the same unreadable payload only once', () => {
    const storage = createMemoryStorage()
    for (const raw of [invalidJson, newer, invalidJson, newer]) {
      storage.setItem(storageKey, raw)
      expect(saveGameData(storage, defaultGameData())).toBe(true)
    }

    expect(storage.getItem(`${storageKey}:backup-1`)).toBe(invalidJson)
    expect(storage.getItem(`${storageKey}:backup-2`)).toBe(newer)
    expect(storage.length).toBe(3)
    expect(loadGameData(storage)).toEqual(defaultGameData())
  })

  it('does not overwrite the original when the backup fails', () => {
    const storage = createMemoryStorage()
    storage.setItem(storageKey, invalidJson)
    const full: StorageLike = {
      getItem: (key) => storage.getItem(key),
      setItem: (key, value) => {
        if (key !== storageKey) {
          throw new Error('quota')
        }
        storage.setItem(key, value)
      },
      removeItem: (key) => storage.removeItem(key),
    }

    expect(saveGameData(full, defaultGameData())).toBe(false)
    expect(storage.getItem(storageKey)).toBe(invalidJson)
  })

  it('does not overwrite data it cannot read', () => {
    const setItem = vi.fn()
    const unreadable: StorageLike = {
      getItem: () => {
        throw new Error('denied')
      },
      setItem,
      removeItem: vi.fn(),
    }

    expect(saveGameData(unreadable, defaultGameData())).toBe(false)
    expect(setItem).not.toHaveBeenCalled()
  })
})
