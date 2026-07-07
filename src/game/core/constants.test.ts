import { describe, expect, it } from 'vitest'
import {
  ENERGIZER_COUNT,
  ENERGIZER_SCORE,
  GHOST_SCORES,
  GRID_COLS,
  GRID_ROWS,
  levelConfig,
  LEVELS,
  LOGIC_HZ,
  PACMAN_BASE_SPEED,
  PELLET_COUNT,
  PELLET_SCORE,
  TILE_SIZE,
} from './constants'

describe('gameplay constants (docs/SPEC.md)', () => {
  it('uses the classic 28x31 grid', () => {
    expect(GRID_COLS).toBe(28)
    expect(GRID_ROWS).toBe(31)
  })

  it('matches the spec scoring table', () => {
    expect(PELLET_SCORE).toBe(10)
    expect(ENERGIZER_SCORE).toBe(50)
    expect(GHOST_SCORES).toEqual([200, 400, 800, 1600])
  })

  it('keeps pellet counts from the spec', () => {
    expect(PELLET_COUNT).toBe(240)
    expect(ENERGIZER_COUNT).toBe(4)
  })

  it('has sane timing values', () => {
    expect(TILE_SIZE).toBeGreaterThan(0)
    expect(LOGIC_HZ).toBeGreaterThan(0)
    expect(PACMAN_BASE_SPEED).toBeGreaterThan(0)
  })

  it('level progression speeds up and shortens frightened, then plateaus', () => {
    expect(levelConfig(1)).toBe(LEVELS[0])
    for (let level = 2; level <= LEVELS.length; level++) {
      const prev = levelConfig(level - 1)
      const cur = levelConfig(level)
      expect(cur.pacmanSpeed).toBeGreaterThan(prev.pacmanSpeed)
      expect(cur.ghostSpeed).toBeGreaterThan(prev.ghostSpeed)
      expect(cur.frightenedTicks).toBeLessThan(prev.frightenedTicks)
      expect(cur.fruitScore).toBeGreaterThanOrEqual(prev.fruitScore)
    }
    // Beyond the table: the last row applies forever.
    expect(levelConfig(LEVELS.length + 5)).toBe(LEVELS[LEVELS.length - 1])
    // SPEC: fruit scores stay within 100-500.
    for (const row of LEVELS) {
      expect(row.fruitScore).toBeGreaterThanOrEqual(100)
      expect(row.fruitScore).toBeLessThanOrEqual(500)
    }
  })
})
