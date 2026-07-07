import { describe, expect, it } from 'vitest'
import { lerp, lerpWrapped } from './interpolate'

describe('lerp', () => {
  it('interpolates linearly between prev and curr', () => {
    expect(lerp(2, 4, 0)).toBe(2)
    expect(lerp(2, 4, 0.5)).toBe(3)
    expect(lerp(2, 4, 1)).toBe(4)
  })
})

describe('lerpWrapped (tunnel teleport)', () => {
  const SPAN = 28

  it('behaves like plain lerp when no wrap is involved', () => {
    expect(lerpWrapped(10, 12, 0.5, SPAN)).toBeCloseTo(11, 12)
    expect(lerpWrapped(12, 10, 0.25, SPAN)).toBeCloseTo(11.5, 12)
  })

  it('takes the short path across the left edge (moving left)', () => {
    // prev 0.1 -> curr 27.9 is a 0.2-tile step through the edge, not a 27.8 sweep.
    expect(lerpWrapped(0.1, 27.9, 0.5, SPAN)).toBeCloseTo(0, 12)
    expect(lerpWrapped(0.1, 27.9, 0.25, SPAN)).toBeCloseTo(0.05, 12)
    expect(lerpWrapped(0.1, 27.9, 0.75, SPAN)).toBeCloseTo(27.95, 12)
  })

  it('takes the short path across the right edge (moving right)', () => {
    expect(lerpWrapped(27.9, 0.1, 0.5, SPAN)).toBeCloseTo(0, 12)
    expect(lerpWrapped(27.9, 0.1, 0.25, SPAN)).toBeCloseTo(27.95, 12)
  })

  it('never sweeps through the middle of the map on a wrap frame', () => {
    for (let i = 0; i <= 10; i++) {
      const alpha = i / 10
      const x = lerpWrapped(27.9, 0.1, alpha, SPAN)
      const inBand = x >= 27.9 - 1e-9 || x <= 0.1 + 1e-9
      expect(inBand, `alpha=${alpha.toFixed(1)} put sprite at ${x}`).toBe(true)
    }
  })

  it('stays within [0, span)', () => {
    expect(lerpWrapped(27.9, 0.1, 0.75, SPAN)).toBeGreaterThanOrEqual(0)
    expect(lerpWrapped(27.9, 0.1, 0.75, SPAN)).toBeLessThan(SPAN)
    expect(lerpWrapped(0.1, 27.9, 0.5, SPAN)).toBeLessThan(SPAN)
  })
})
