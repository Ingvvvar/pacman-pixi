import { describe, expect, it } from 'vitest'
import { LOGIC_HZ, PACMAN_BASE_SPEED, PACMAN_SPAWN_TILE } from './constants'
import type { Direction } from './direction'
import { parseMaze, type Maze } from './maze'
import { createPacman, setPendingDirection, tickPacman, type PacmanState } from './pacman'

/** Distance per tick at the default (level 1) speed. */
const PACMAN_STEP = PACMAN_BASE_SPEED / LOGIC_HZ

const maze: Maze = parseMaze()

/** Ticks needed to travel exactly `tiles` tiles at base speed (integer for even tiles). */
function ticksForTiles(tiles: number): number {
  const ticks = (tiles * LOGIC_HZ) / PACMAN_BASE_SPEED
  if (!Number.isInteger(ticks)) throw new Error(`non-integer tick count for ${tiles} tiles`)
  return ticks
}

function pacmanAt(x: number, y: number, dir: Direction): PacmanState {
  const state = createPacman()
  state.x = x
  state.y = y
  state.dir = dir
  return state
}

function run(state: PacmanState, ticks: number): void {
  for (let i = 0; i < ticks; i++) tickPacman(state, maze)
}

describe('createPacman', () => {
  it('spawns centered between the classic spawn tile and its right neighbour, facing left', () => {
    const p = createPacman()
    expect(p.x).toBe(PACMAN_SPAWN_TILE.col + 1)
    expect(p.y).toBe(PACMAN_SPAWN_TILE.row + 0.5)
    expect(p.dir).toBe('left')
    expect(p.pendingDir).toBeNull()
    expect(p.moving).toBe(true)
  })
})

describe('movement', () => {
  it('moves at base speed along a corridor', () => {
    // Row 5 is a full open corridor (cols 1..26).
    const p = pacmanAt(20.5, 5.5, 'left')
    run(p, ticksForTiles(2))
    expect(p.x).toBeCloseTo(18.5, 9)
    expect(p.y).toBe(5.5)
    expect(p.distanceTravelled).toBeCloseTo(2, 9)
  })

  it('honors the speed parameter (level progression)', () => {
    const slow = pacmanAt(20.5, 5.5, 'left')
    const fast = pacmanAt(20.5, 5.5, 'left')
    for (let i = 0; i < 30; i++) {
      tickPacman(slow, maze, 8)
      tickPacman(fast, maze, 10)
    }
    expect(fast.distanceTravelled).toBeCloseTo(5, 9)
    expect(slow.distanceTravelled).toBeCloseTo(4, 9)
    expect(fast.x).toBeLessThan(slow.x) // moved farther left
  })

  it('stops exactly at the tile center in front of a wall and stays stopped', () => {
    // Row 5: col 0 is a wall, so leftmost walkable tile is col 1 (center x=1.5).
    const p = pacmanAt(3.5, 5.5, 'left')
    run(p, ticksForTiles(4))
    expect(p.x).toBe(1.5)
    expect(p.moving).toBe(false)
    run(p, 10)
    expect(p.x).toBe(1.5)
    expect(p.y).toBe(5.5)
  })

  it('resumes from a stop when a walkable direction is requested', () => {
    const p = pacmanAt(3.5, 5.5, 'left')
    run(p, ticksForTiles(4)) // now stopped at (1.5, 5.5)
    setPendingDirection(p, 'down')
    run(p, ticksForTiles(2))
    expect(p.dir).toBe('down')
    expect(p.moving).toBe(true)
    expect(p.x).toBe(1.5)
    expect(p.y).toBeCloseTo(7.5, 9)
  })
})

describe('turn buffering', () => {
  it('executes a buffered turn at the first valid intersection, exactly aligned to the tile center', () => {
    // Moving left along row 5; the first downward opening is col 9 (row 6 col 9
    // is walkable). Down that shaft, row 9 is a wall, so it stops at (9, 8).
    const p = pacmanAt(10.5, 5.5, 'left')
    setPendingDirection(p, 'down')
    run(p, ticksForTiles(6))
    expect(p.dir).toBe('down')
    expect(p.pendingDir).toBeNull()
    expect(p.x).toBe(9.5) // perpendicular axis exactly at the tile center
    expect(p.y).toBe(8.5) // stopped exactly at the wall below the shaft
    expect(p.moving).toBe(false)
  })

  it('keeps an invalid buffered turn until the next intersection where it applies', () => {
    // Moving left along row 5 from col 20; the downward opening is at col 18
    // (row 6), so the buffer must survive cols 20 and 19 where down is a wall.
    const p = pacmanAt(20.5, 5.5, 'left')
    setPendingDirection(p, 'down')
    // +1 tick: float rounding leaves the 15th tick a hair short of the center.
    run(p, ticksForTiles(2) + 1)
    expect(p.x).toBe(18.5)
    expect(p.dir).toBe('down')
    run(p, ticksForTiles(2))
    expect(p.y).toBeCloseTo(7.5 + PACMAN_STEP, 6)
    expect(p.x).toBe(18.5)
  })

  it('reverses 180 degrees immediately, mid-tile', () => {
    const p = pacmanAt(20.5, 5.5, 'left')
    run(p, 3) // somewhere mid-tile
    const xBefore = p.x
    expect(xBefore).toBeLessThan(20.5)
    setPendingDirection(p, 'right')
    tickPacman(p, maze)
    expect(p.dir).toBe('right')
    expect(p.pendingDir).toBeNull()
    expect(p.x).toBeGreaterThan(xBefore)
  })
})

describe('walls, door and house', () => {
  it('cannot enter the ghost house door', () => {
    // Tile (13, 11) is open path right above the door row (12).
    const p = pacmanAt(13.5, 11.5, 'down')
    run(p, ticksForTiles(4))
    expect(p.y).toBe(11.5)
    expect(p.moving).toBe(false)
  })

  it('cannot turn into a wall: buffered wall-ward turn never fires on a straight', () => {
    // Moving right along row 1 (corridor over solid wall row 0): 'up' is never valid.
    const p = pacmanAt(2.5, 1.5, 'right')
    setPendingDirection(p, 'up')
    run(p, ticksForTiles(4))
    expect(p.dir).toBe('right')
    expect(p.pendingDir).toBe('up') // still buffered, never applied
    expect(p.y).toBe(1.5)
  })
})

describe('tunnel', () => {
  it('wraps through the left edge and keeps moving', () => {
    const p = pacmanAt(2.5, 14.5, 'left')
    run(p, ticksForTiles(4))
    expect(p.x).toBeCloseTo(26.5, 9)
    expect(p.y).toBe(14.5)
    expect(p.moving).toBe(true)
    expect(p.dir).toBe('left')
  })

  it('wraps through the right edge and keeps moving', () => {
    const p = pacmanAt(25.5, 14.5, 'right')
    run(p, ticksForTiles(4))
    expect(p.x).toBeCloseTo(1.5, 9)
    expect(p.y).toBe(14.5)
    expect(p.moving).toBe(true)
  })

  it('keeps x within [0, cols) at every tick while wrapping', () => {
    const p = pacmanAt(2.5, 14.5, 'left')
    for (let i = 0; i < ticksForTiles(6); i++) {
      tickPacman(p, maze)
      expect(p.x).toBeGreaterThanOrEqual(0)
      expect(p.x).toBeLessThan(maze.cols)
    }
  })
})
