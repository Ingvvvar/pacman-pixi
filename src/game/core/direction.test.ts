import { describe, expect, it } from 'vitest'
import { DIRECTIONS, DIRECTION_VECTORS, opposite, type Direction } from './direction'

describe('direction', () => {
  it('defines all four directions', () => {
    expect([...DIRECTIONS].sort()).toEqual(['down', 'left', 'right', 'up'])
  })

  it('maps each direction to a unit axis vector', () => {
    expect(DIRECTION_VECTORS.up).toEqual({ dx: 0, dy: -1 })
    expect(DIRECTION_VECTORS.down).toEqual({ dx: 0, dy: 1 })
    expect(DIRECTION_VECTORS.left).toEqual({ dx: -1, dy: 0 })
    expect(DIRECTION_VECTORS.right).toEqual({ dx: 1, dy: 0 })
  })

  it('opposite() flips each direction and is an involution', () => {
    const pairs: Array<[Direction, Direction]> = [
      ['up', 'down'],
      ['left', 'right'],
    ]
    for (const [a, b] of pairs) {
      expect(opposite(a)).toBe(b)
      expect(opposite(b)).toBe(a)
    }
    for (const dir of DIRECTIONS) {
      expect(opposite(opposite(dir))).toBe(dir)
    }
  })
})
