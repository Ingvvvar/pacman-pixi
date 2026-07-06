import { describe, expect, it } from 'vitest'
import {
  ENERGIZER_COUNT,
  ENERGIZER_SCORE,
  GHOST_SCORES,
  GRID_COLS,
  GRID_ROWS,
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
})
