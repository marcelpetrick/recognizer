import { canonicalDeck } from './deck'
import { createCardLayout, layoutLimits } from './layout'

function overlaps(
  first: { x: number; y: number; size: number },
  second: { x: number; y: number; size: number },
): boolean {
  const distance = Math.hypot(first.x - second.x, first.y - second.y)
  return distance < (first.size + second.size) / 2
}

describe('card layout', () => {
  it('is deterministic and preserves all card symbols', () => {
    const card = canonicalDeck[0]
    const first = createCardLayout(card, 42)
    const second = createCardLayout(card, 42)

    expect(first).toEqual(second)
    expect(
      first.map((placement) => placement.symbolId).sort((a, b) => a - b),
    ).toEqual([...card.symbolIds].sort((a, b) => a - b))
  })

  it('replays the exact arrangement of a seed', () => {
    const [first] = createCardLayout(canonicalDeck[0], 42)

    expect(first.symbolId).toBe(2)
    expect(first.x).toBeCloseTo(50.3118616, 6)
    expect(first.y).toBeCloseTo(14.9136866, 6)
    expect(first.size).toBeCloseTo(17.4169512, 6)
    expect(first.rotation).toBeCloseTo(-27.5083892, 6)
  })

  it('uses the whole range of sizes, rotations and offsets', () => {
    const placements = Array.from({ length: 100 }, (_, seed) =>
      createCardLayout(canonicalDeck[0], seed),
    )
    const spread = (values: number[]) =>
      Math.max(...values) - Math.min(...values)
    const all = placements.flat()
    const topSlot = placements.map(([placement]) => placement)

    expect(spread(all.map(({ size }) => size))).toBeGreaterThan(2.8)
    expect(spread(all.map(({ rotation }) => rotation))).toBeGreaterThan(100)
    expect(spread(topSlot.map(({ x }) => x))).toBeGreaterThan(2)
    expect(spread(topSlot.map(({ y }) => y))).toBeGreaterThan(2)
  })

  // Collects violations and asserts once: an expect call per comparison made
  // this test spend most of its time in the assertion library.
  it('keeps symbols separate, inside the card, and within visual limits', () => {
    const { minSize, maxSize, maxRotation, hitSize, safeEdge } = layoutLimits
    const violations: string[] = []

    canonicalDeck.slice(0, 20).forEach((card) => {
      for (let seed = 0; seed < 50; seed += 1) {
        const placements = createCardLayout(card, seed)
        const check = (holds: boolean, rule: string) => {
          if (!holds) violations.push(`card ${card.id}, seed ${seed}: ${rule}`)
        }

        check(placements.length === 8, 'eight symbols')
        placements.forEach((placement, index) => {
          const { x, y, size, rotation } = placement
          const inside = (center: number) =>
            center - size / 2 >= safeEdge && center + size / 2 <= 100 - safeEdge

          check(size >= minSize && size <= maxSize, 'size')
          check(placement.hitSize === hitSize, 'hit size')
          check(Math.abs(rotation) <= maxRotation, 'rotation')
          check(inside(x) && inside(y), 'inside the card')

          placements.slice(index + 1).forEach((other) => {
            check(!overlaps(placement, other), 'separate symbols')
            check(
              !overlaps(
                { ...placement, size: placement.hitSize },
                { ...other, size: other.hitSize },
              ),
              'separate touch targets',
            )
          })
        })
      }
    })

    expect(violations).toEqual([])
  })
})
