import {
  canonicalDeck,
  cardCount,
  sharedSymbols,
  symbolCount,
  symbolsPerCard,
} from './deck'

describe('canonical projective-plane deck', () => {
  it('contains 57 cards with eight unique valid symbols each', () => {
    expect(canonicalDeck).toHaveLength(cardCount)

    canonicalDeck.forEach((card, index) => {
      expect(card.id).toBe(index)
      expect(card.symbolIds).toHaveLength(symbolsPerCard)
      expect(new Set(card.symbolIds).size).toBe(symbolsPerCard)
      card.symbolIds.forEach((symbolId) => {
        expect(symbolId).toBeGreaterThanOrEqual(0)
        expect(symbolId).toBeLessThan(symbolCount)
      })
    })
  })

  it('keeps the canonical membership stable', () => {
    const symbolsOf = (id: number) => canonicalDeck[id].symbolIds

    expect(symbolsOf(0)).toEqual([0, 1, 2, 3, 4, 5, 6, 49])
    expect(symbolsOf(1)).toEqual([7, 8, 9, 10, 11, 12, 13, 49])
    expect(symbolsOf(8)).toEqual([7, 15, 23, 31, 39, 47, 6, 50])
    expect(symbolsOf(49)).toEqual([0, 7, 14, 21, 28, 35, 42, 56])
    expect(symbolsOf(56)).toEqual([49, 50, 51, 52, 53, 54, 55, 56])
  })

  it('uses every symbol on exactly eight cards', () => {
    const occurrences = Array.from({ length: symbolCount }, () => 0)

    canonicalDeck.forEach((card) => {
      card.symbolIds.forEach((symbolId) => {
        occurrences[symbolId] += 1
      })
    })

    expect(occurrences).toEqual(Array.from({ length: symbolCount }, () => 8))
  })

  it('gives every pair of distinct cards exactly one shared symbol', () => {
    for (let first = 0; first < canonicalDeck.length; first += 1) {
      for (let second = first + 1; second < canonicalDeck.length; second += 1) {
        expect(
          sharedSymbols(canonicalDeck[first], canonicalDeck[second]),
        ).toHaveLength(1)
      }
    }
  })
})
