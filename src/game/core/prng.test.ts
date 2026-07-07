import { describe, expect, it } from 'vitest'
import { nextIntBelow, nextRandom } from './prng'

describe('seeded PRNG (mulberry32)', () => {
  it('same seed gives the identical sequence', () => {
    const runSequence = (seed: number): number[] => {
      const values: number[] = []
      let state = seed
      for (let i = 0; i < 10; i++) {
        const next = nextRandom(state)
        state = next.state
        values.push(next.value)
      }
      return values
    }
    expect(runSequence(12345)).toEqual(runSequence(12345))
    expect(runSequence(12345)).not.toEqual(runSequence(54321))
  })

  it('values are in [0, 1) and states advance', () => {
    let state = 42
    for (let i = 0; i < 100; i++) {
      const next = nextRandom(state)
      expect(next.value).toBeGreaterThanOrEqual(0)
      expect(next.value).toBeLessThan(1)
      expect(next.state).not.toBe(state)
      state = next.state
    }
  })

  it('nextIntBelow stays within [0, bound) and covers the range', () => {
    let state = 7
    const seen = new Set<number>()
    for (let i = 0; i < 200; i++) {
      const next = nextIntBelow(state, 4)
      expect(next.value).toBeGreaterThanOrEqual(0)
      expect(next.value).toBeLessThan(4)
      expect(Number.isInteger(next.value)).toBe(true)
      seen.add(next.value)
      state = next.state
    }
    expect(seen.size).toBe(4) // all four outcomes occur over 200 draws
  })
})
