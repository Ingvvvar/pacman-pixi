import { describe, expect, it } from 'vitest'
import { GHOST_HOUSE, levelConfig } from '../constants'
import { parseMaze } from '../maze'
import { createPacman } from '../pacman'
import { nextIntBelow } from '../prng'
import { chooseDirection, createGhosts, tickGhost, type GhostState, type GhostWorld } from './ghost'

const maze = parseMaze()
const FRIGHTENED_TICKS = levelConfig(1).frightenedTicks

function makeWorld(overrides: Partial<GhostWorld> = {}): GhostWorld {
  return {
    maze,
    mode: 'scatter',
    level: 1,
    rngState: 1,
    frightenedTicksLeft: 0,
    pacman: createPacman(),
    ghosts: createGhosts(),
    ...overrides,
  }
}

function ghostAt(x: number, y: number, dir: GhostState['dir'], overrides: Partial<GhostState> = {}): GhostState {
  return {
    name: 'blinky',
    x,
    y,
    dir,
    status: 'active',
    frightened: false,
    reverseQueued: false,
    ...overrides,
  }
}

function run(ghost: GhostState, world: GhostWorld, ticks: number): void {
  for (let i = 0; i < ticks; i++) tickGhost(ghost, world)
}

describe('createGhosts', () => {
  it('creates the four ghosts in fixed order with classic start posts', () => {
    const ghosts = createGhosts()
    expect(ghosts.map((g) => g.name)).toEqual(['blinky', 'pinky', 'inky', 'clyde'])
    // Blinky starts outside, above the door; the rest wait in the house.
    expect(ghosts[0].status).toBe('active')
    expect(ghosts[0].x).toBe(GHOST_HOUSE.doorX)
    expect(ghosts[0].y).toBe(GHOST_HOUSE.exitY)
    expect(ghosts.slice(1).every((g) => g.status === 'house')).toBe(true)
  })
})

describe('chooseDirection', () => {
  // (6, 5) is a 4-way junction on the open row-5 corridor.
  it('minimizes euclidean distance to the target', () => {
    const ghost = ghostAt(6.5, 5.5, 'up') // banned: down
    const world = makeWorld()
    expect(chooseDirection(ghost, world, { col: 0, row: 5 })).toBe('left')
    expect(chooseDirection(ghost, world, { col: 27, row: 5 })).toBe('right')
    expect(chooseDirection(ghost, world, { col: 6, row: 0 })).toBe('up')
  })

  it('breaks ties in classic priority: up beats left, left beats down', () => {
    const world = makeWorld()
    // Target (5,4): up-candidate (6,4) and left-candidate (5,5) both at distance 1.
    expect(chooseDirection(ghostAt(6.5, 5.5, 'up'), world, { col: 5, row: 4 })).toBe('up')
    // Banned right (dir left): candidates up/left/down; target (5,6):
    // left (5,5) and down (6,6) both at distance 1 -> left wins.
    expect(chooseDirection(ghostAt(6.5, 5.5, 'left'), world, { col: 5, row: 6 })).toBe('left')
  })

  it('never reverses: continues along a corridor even when the target is behind', () => {
    // (10, 5) is a straight corridor tile: up/down are walls.
    const ghost = ghostAt(10.5, 5.5, 'left')
    expect(chooseDirection(ghost, makeWorld(), { col: 27, row: 5 })).toBe('left')
  })

  it('must not turn up on restricted tiles in scatter/chase', () => {
    // (12, 11): junction in front of the house; up (12,10) is walkable.
    const ghost = ghostAt(12.5, 11.5, 'left')
    expect(chooseDirection(ghost, makeWorld(), { col: 12, row: 5 })).toBe('left')
  })

  it('restricted tiles do not apply to eaten ghosts', () => {
    const eyes = ghostAt(12.5, 11.5, 'left', { status: 'eaten' })
    expect(chooseDirection(eyes, makeWorld(), { col: 12, row: 5 })).toBe('up')
  })

  it('frightened picks uniformly via the seeded PRNG and advances its state', () => {
    const world = makeWorld({ rngState: 123 })
    const ghost = ghostAt(6.5, 5.5, 'up', { frightened: true })
    // Candidates in priority order at this junction: up, left, right.
    const expected = nextIntBelow(123, 3)
    const dir = chooseDirection(ghost, world, null)
    expect(dir).toBe(['up', 'left', 'right'][expected.value])
    expect(world.rngState).toBe(expected.state)
  })

  it('frightened choice is deterministic for the same PRNG state', () => {
    const a = chooseDirection(ghostAt(6.5, 5.5, 'up', { frightened: true }), makeWorld({ rngState: 77 }), null)
    const b = chooseDirection(ghostAt(6.5, 5.5, 'up', { frightened: true }), makeWorld({ rngState: 77 }), null)
    expect(a).toBe(b)
  })
})

describe('tickGhost: active movement', () => {
  it('a queued reversal flips the direction immediately', () => {
    const ghost = ghostAt(10.2, 5.5, 'left', { reverseQueued: true })
    const world = makeWorld()
    tickGhost(ghost, world)
    expect(ghost.dir).toBe('right')
    expect(ghost.reverseQueued).toBe(false)
    expect(ghost.x).toBeGreaterThan(10.2)
  })

  it('wraps through the tunnel like pacman', () => {
    const ghost = ghostAt(2.5, 14.5, 'left')
    const world = makeWorld()
    run(ghost, world, 60) // 7.5 tiles at ghost speed
    expect(ghost.x).toBeGreaterThan(14) // wrapped to the right half
    expect(ghost.y).toBe(14.5)
  })
})

describe('house, exiting, eaten, entering', () => {
  it('a house ghost bounces vertically in place', () => {
    const world = makeWorld()
    const pinky = createGhosts()[1]
    const ys = new Set<number>()
    for (let i = 0; i < 120; i++) {
      tickGhost(pinky, world)
      ys.add(pinky.y)
      expect(pinky.y).toBeGreaterThanOrEqual(GHOST_HOUSE.centerY - 0.5)
      expect(pinky.y).toBeLessThanOrEqual(GHOST_HOUSE.centerY + 0.5)
      expect(pinky.x).toBe(GHOST_HOUSE.slotX.pinky)
    }
    expect(ys.size).toBeGreaterThan(2) // actually moving, not parked
    expect(pinky.status).toBe('house')
  })

  /** Ticks until the ghost's status becomes `status` (it then walks off on its own). */
  function ticksUntil(ghost: GhostState, world: GhostWorld, status: GhostState['status'], cap = 300): number {
    let ticks = 0
    while (ghost.status !== status && ticks < cap) {
      tickGhost(ghost, world)
      ticks++
    }
    return ticks
  }

  it('an exiting ghost leaves through the door and becomes active facing left', () => {
    const world = makeWorld()
    const inky = createGhosts()[2]
    inky.status = 'exiting'
    const ticks = ticksUntil(inky, world, 'active')
    expect(ticks).toBeLessThan(300)
    expect(inky.status).toBe('active')
    expect(inky.x).toBe(GHOST_HOUSE.doorX)
    expect(inky.y).toBe(GHOST_HOUSE.exitY)
    expect(inky.dir).toBe('left')
  })

  it('eaten eyes travel to the house, descend, revive and exit non-frightened', () => {
    const world = makeWorld({ frightenedTicksLeft: FRIGHTENED_TICKS })
    const ghost = ghostAt(18.5, 11.5, 'left', { status: 'eaten' })
    const enteringTicks = ticksUntil(ghost, world, 'entering')
    expect(enteringTicks).toBeLessThan(300) // eyes actually found the door
    const ticks = ticksUntil(ghost, world, 'active')
    expect(ticks).toBeLessThan(300)
    expect(ghost.frightened).toBe(false) // revived into the wave mode, not frightened
    expect(ghost.x).toBe(GHOST_HOUSE.doorX)
    expect(ghost.y).toBe(GHOST_HOUSE.exitY)
  })
})
