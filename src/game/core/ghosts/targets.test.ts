import { describe, expect, it } from 'vitest'
import { chaseTarget, distanceSq, GHOST_ORDER, SCATTER_TARGETS, type ChaseContext } from './targets'

function ctx(overrides: Partial<ChaseContext> = {}): ChaseContext {
  return {
    pacmanTile: { col: 10, row: 20 },
    pacmanDir: 'left',
    blinkyTile: { col: 14, row: 11 },
    selfTile: { col: 0, row: 0 },
    ...overrides,
  }
}

describe('ghost order', () => {
  it('is fixed: blinky, pinky, inky, clyde', () => {
    expect(GHOST_ORDER).toEqual(['blinky', 'pinky', 'inky', 'clyde'])
  })
})

describe('scatter targets', () => {
  it('sit in the four corners (outside the map is fine — metric only)', () => {
    expect(SCATTER_TARGETS.blinky.row).toBeLessThan(0)
    expect(SCATTER_TARGETS.pinky.row).toBeLessThan(0)
    expect(SCATTER_TARGETS.inky.row).toBeGreaterThanOrEqual(31)
    expect(SCATTER_TARGETS.clyde.row).toBeGreaterThanOrEqual(31)
    expect(SCATTER_TARGETS.blinky.col).toBeGreaterThan(SCATTER_TARGETS.pinky.col)
    expect(SCATTER_TARGETS.inky.col).toBeGreaterThan(SCATTER_TARGETS.clyde.col)
  })
})

describe('chase targets', () => {
  it('blinky targets the pacman tile', () => {
    expect(chaseTarget('blinky', ctx())).toEqual({ col: 10, row: 20 })
  })

  it('pinky targets 4 tiles ahead of pacman, per direction (no overflow bug)', () => {
    expect(chaseTarget('pinky', ctx({ pacmanDir: 'left' }))).toEqual({ col: 6, row: 20 })
    expect(chaseTarget('pinky', ctx({ pacmanDir: 'right' }))).toEqual({ col: 14, row: 20 })
    expect(chaseTarget('pinky', ctx({ pacmanDir: 'down' }))).toEqual({ col: 10, row: 24 })
    // Classic arcade shifts the up-target 4 tiles left (overflow bug); we do not.
    expect(chaseTarget('pinky', ctx({ pacmanDir: 'up' }))).toEqual({ col: 10, row: 16 })
  })

  it('inky doubles the vector from blinky through the point 2 ahead of pacman', () => {
    // 2 ahead of pacman (left): (8, 20); doubled from blinky (14, 11): (2, 29).
    expect(chaseTarget('inky', ctx())).toEqual({ col: 2, row: 29 })
  })

  it('clyde chases pacman when farther than 8 tiles, else retreats to his corner', () => {
    const far = ctx({ selfTile: { col: 10, row: 5 } }) // distance 15 > 8
    expect(chaseTarget('clyde', far)).toEqual({ col: 10, row: 20 })
    const near = ctx({ selfTile: { col: 10, row: 14 } }) // distance 6 < 8
    expect(chaseTarget('clyde', near)).toEqual(SCATTER_TARGETS.clyde)
    const boundary = ctx({ selfTile: { col: 10, row: 12 } }) // exactly 8: corner (classic: strictly farther)
    expect(chaseTarget('clyde', boundary)).toEqual(SCATTER_TARGETS.clyde)
  })
})

describe('distanceSq', () => {
  it('is the squared euclidean distance', () => {
    expect(distanceSq({ col: 0, row: 0 }, { col: 3, row: 4 })).toBe(25)
  })
})
