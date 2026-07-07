import { describe, expect, it } from 'vitest'
import {
  DEATH_FREEZE_TICKS,
  ENERGIZER_COUNT,
  ENERGIZER_SCORE,
  GHOST_HOUSE,
  LOGIC_HZ,
  PACMAN_BASE_SPEED,
  PACMAN_SPAWN_TILE,
  PELLET_COUNT,
  PELLET_SCORE,
  RESPAWN_FREEZE_TICKS,
  STARTING_LIVES,
} from './constants'
import type { Direction } from './direction'
import type { GhostState } from './ghosts/ghost'
import { setPendingDirection } from './pacman'
import { createGame, tickGame, type GameState, type TickEvent } from './gameState'

function ticksForTiles(tiles: number): number {
  return (tiles * LOGIC_HZ) / PACMAN_BASE_SPEED
}

/** Runs n ticks, collecting all emitted events. */
function run(game: GameState, n: number): TickEvent[] {
  const events: TickEvent[] = []
  for (let i = 0; i < n; i++) events.push(...tickGame(game))
  return events
}

function pelletEvents(events: TickEvent[]): Extract<TickEvent, { type: 'pelletEaten' }>[] {
  return events.filter((e): e is Extract<TickEvent, { type: 'pelletEaten' }> => e.type === 'pelletEaten')
}

function placePacman(game: GameState, x: number, y: number, dir: Direction): void {
  game.pacman.x = x
  game.pacman.y = y
  game.pacman.dir = dir
}

function placeGhost(
  game: GameState,
  index: number,
  x: number,
  y: number,
  dir: Direction,
  overrides: Partial<GhostState> = {},
): GhostState {
  const ghost = game.ghosts[index]
  Object.assign(ghost, { x, y, dir, status: 'active' }, overrides)
  return ghost
}

/** Parks all ghosts far away so movement tests stay collision-free. */
function parkGhosts(game: GameState): void {
  for (const ghost of game.ghosts) {
    ghost.status = 'house'
    ghost.x = GHOST_HOUSE.slotX[ghost.name]
    ghost.y = GHOST_HOUSE.centerY
  }
}

describe('createGame', () => {
  it('starts with classic initial state', () => {
    const game = createGame()
    expect(game.score).toBe(0)
    expect(game.lives).toBe(STARTING_LIVES)
    expect(game.pelletsRemaining).toBe(PELLET_COUNT + ENERGIZER_COUNT)
    expect(game.pacman.x).toBe(PACMAN_SPAWN_TILE.col + 1)
    expect(game.pacman.y).toBe(PACMAN_SPAWN_TILE.row + 0.5)
    expect(game.status).toBe('playing')
    expect(game.mode).toBe('scatter')
    expect(game.ghosts.map((g) => g.name)).toEqual(['blinky', 'pinky', 'inky', 'clyde'])
  })

  it('spawn tile holds no pellet: the first tick eats nothing', () => {
    const game = createGame()
    expect(pelletEvents(tickGame(game))).toEqual([])
    expect(game.score).toBe(0)
  })
})

describe('eating pellets', () => {
  function gameOnRow5(): GameState {
    // Row 5 is a full pellet corridor; start centered on tile (20, 5).
    const game = createGame()
    parkGhosts(game)
    placePacman(game, 20.5, 5.5, 'left')
    return game
  }

  it('eats a pellet per visited tile, scoring and decrementing the remainder', () => {
    const game = gameOnRow5()
    const events = pelletEvents(run(game, ticksForTiles(2))) // visits tiles 20, 19, 18
    expect(events).toHaveLength(3)
    expect(events.every((e) => e.kind === 'pellet')).toBe(true)
    expect(game.score).toBe(3 * PELLET_SCORE)
    expect(game.pelletsRemaining).toBe(PELLET_COUNT + ENERGIZER_COUNT - 3)
    // Events carry running snapshots for the bridge.
    expect(events[2].score).toBe(3 * PELLET_SCORE)
    expect(events[2].pelletsRemaining).toBe(PELLET_COUNT + ENERGIZER_COUNT - 3)
  })

  it('never eats the same pellet twice', () => {
    const game = gameOnRow5()
    run(game, ticksForTiles(2))
    const scoreAfter = game.score
    setPendingDirection(game.pacman, 'right') // reverse back over eaten tiles
    const events = pelletEvents(run(game, ticksForTiles(2)))
    expect(events).toEqual([])
    expect(game.score).toBe(scoreAfter)
  })

  it('eats an energizer for its higher score', () => {
    // Column 1 going up from row 4 passes pellet (1,4), energizer (1,3), pellet (1,2).
    const game = createGame()
    parkGhosts(game)
    placePacman(game, 1.5, 4.5, 'up')
    const events = pelletEvents(run(game, ticksForTiles(2)))
    const energizers = events.filter((e) => e.kind === 'energizer')
    expect(energizers).toHaveLength(1)
    expect(energizers[0].pos).toEqual({ col: 1, row: 3 })
    expect(game.score).toBe(2 * PELLET_SCORE + ENERGIZER_SCORE)
  })
})

describe('energizer and frightened ghosts', () => {
  it('frightens active ghosts and starts the timer', () => {
    const game = createGame()
    placePacman(game, 1.5, 4.5, 'up')
    expect(game.ghosts[0].status).toBe('active') // blinky roams from the start
    run(game, ticksForTiles(2))
    expect(game.frightenedTicksLeft).toBeGreaterThan(0)
    expect(game.ghosts[0].frightened).toBe(true)
  })

  it('an eaten ghost ignores the energizer and revives non-frightened', () => {
    const game = createGame()
    placePacman(game, 1.5, 4.5, 'up')
    const eyes = placeGhost(game, 0, 18.5, 11.5, 'left', { status: 'eaten' })
    let revived = -1
    for (let i = 0; i < 300 && revived < 0; i++) {
      tickGame(game)
      if (eyes.status === 'active') revived = i
    }
    expect(revived).toBeGreaterThanOrEqual(0) // made it home and out again
    expect(game.frightenedTicksLeft).toBeGreaterThan(0) // timer still running
    expect(eyes.frightened).toBe(false) // but the revived ghost hunts in wave mode
  })
})

describe('collisions (processing order: blinky -> pinky -> inky -> clyde)', () => {
  it('same-tile contact with a normal ghost kills pacman and freezes the world', () => {
    const game = createGame()
    parkGhosts(game)
    placePacman(game, 10.5, 5.5, 'left')
    placeGhost(game, 0, 10.7, 5.5, 'left')
    const events = run(game, 1)
    expect(events.some((e) => e.type === 'pacmanDied' && e.lives === STARTING_LIVES - 1)).toBe(true)
    expect(game.status).toBe('dying')
    expect(game.lives).toBe(STARTING_LIVES - 1)
    const frozenX = game.pacman.x
    run(game, 5)
    expect(game.pacman.x).toBe(frozenX) // world frozen during death
  })

  it('swapping tiles in one tick also collides (no classic pass-through bug)', () => {
    const game = createGame()
    parkGhosts(game)
    placePacman(game, 10.05, 5.5, 'left')
    placeGhost(game, 0, 9.95, 5.5, 'right')
    run(game, 1)
    expect(game.status).toBe('dying') // they never share a tile, but must still collide
  })

  it('eating frightened ghosts scores the growing chain', () => {
    const game = createGame()
    parkGhosts(game)
    placePacman(game, 10.5, 5.5, 'left')
    game.frightenedTicksLeft = 600
    placeGhost(game, 0, 10.6, 5.5, 'left', { frightened: true })
    placeGhost(game, 1, 10.4, 5.5, 'right', { frightened: true })
    const events = run(game, 1)
    const eatenEvents = events.filter((e) => e.type === 'ghostEaten')
    expect(eatenEvents.map((e) => e.type === 'ghostEaten' && e.ghost)).toEqual(['blinky', 'pinky'])
    expect(game.ghostChain).toBe(2)
    expect(game.score).toBe(PELLET_SCORE + 200 + 400) // pellet at (10,5) + the chain
    expect(game.ghosts[0].status).toBe('eaten')
    expect(game.ghosts[1].status).toBe('eaten')
    expect(game.status).toBe('playing')
  })

  it('one tick, frightened ghost EARLIER in order + normal ghost later: both events fire', () => {
    const game = createGame()
    parkGhosts(game)
    placePacman(game, 10.5, 5.5, 'left')
    game.frightenedTicksLeft = 600
    placeGhost(game, 0, 10.6, 5.5, 'left', { frightened: true }) // blinky: frightened
    placeGhost(game, 3, 10.4, 5.5, 'right') // clyde: normal
    const events = run(game, 1)
    expect(events.some((e) => e.type === 'ghostEaten' && e.ghost === 'blinky')).toBe(true)
    expect(events.some((e) => e.type === 'pacmanDied')).toBe(true)
    expect(game.ghosts[0].status).toBe('eaten') // the meal happened before the death
    expect(game.score).toBe(PELLET_SCORE + 200)
    expect(game.lives).toBe(STARTING_LIVES - 1)
    expect(game.status).toBe('dying')
  })

  it('one tick, normal ghost EARLIER in order: death stops processing, frightened survives', () => {
    const game = createGame()
    parkGhosts(game)
    placePacman(game, 10.5, 5.5, 'left')
    game.frightenedTicksLeft = 600
    placeGhost(game, 0, 10.4, 5.5, 'right') // blinky: normal, first in order
    placeGhost(game, 1, 10.6, 5.5, 'left', { frightened: true }) // pinky: frightened
    const events = run(game, 1)
    expect(events.some((e) => e.type === 'pacmanDied')).toBe(true)
    expect(events.some((e) => e.type === 'ghostEaten')).toBe(false)
    expect(game.ghosts[1].status).toBe('active') // never processed as a meal
    expect(game.ghosts[1].frightened).toBe(true)
    expect(game.score).toBe(PELLET_SCORE) // just the pellet, no chain
  })

  it('eaten ghosts (eyes) pass through pacman without colliding', () => {
    const game = createGame()
    parkGhosts(game)
    placePacman(game, 10.5, 5.5, 'left')
    placeGhost(game, 0, 10.5, 5.5, 'left', { status: 'eaten' })
    run(game, 1)
    expect(game.status).toBe('playing')
    expect(game.lives).toBe(STARTING_LIVES)
  })
})

describe('death, respawn and game over', () => {
  function killPacman(game: GameState): void {
    placePacman(game, 10.5, 5.5, 'left')
    placeGhost(game, 0, 10.5, 5.5, 'left')
    tickGame(game)
    expect(game.status).toBe('dying')
  }

  it('death resets positions and modes but keeps score and eaten pellets', () => {
    const game = createGame()
    parkGhosts(game)
    placePacman(game, 20.5, 5.5, 'left')
    run(game, ticksForTiles(2)) // eat a few pellets first
    game.frightenedTicksLeft = 100
    killPacman(game) // the kill tick itself eats the pellet under pacman
    const scoreBefore = game.score
    const eatenBefore = game.eaten.size
    expect(eatenBefore).toBeGreaterThan(0)
    run(game, DEATH_FREEZE_TICKS)
    expect(game.status).toBe('respawning')
    expect(game.pacman.x).toBe(PACMAN_SPAWN_TILE.col + 1) // back at spawn
    expect(game.ghosts[0].status).toBe('active') // blinky reset outside
    expect(game.ghosts.slice(1).every((g) => g.status === 'house')).toBe(true)
    expect(game.mode).toBe('scatter')
    expect(game.frightenedTicksLeft).toBe(0)
    expect(game.score).toBe(scoreBefore)
    expect(game.eaten.size).toBe(eatenBefore) // pellets stay eaten
    run(game, RESPAWN_FREEZE_TICKS)
    expect(game.status).toBe('playing')
  })

  it('reaches game over at zero lives and stays inert', () => {
    const game = createGame()
    parkGhosts(game)
    game.lives = 1
    killPacman(game)
    expect(game.lives).toBe(0)
    run(game, DEATH_FREEZE_TICKS)
    expect(game.status).toBe('gameOver')
    const x = game.pacman.x
    expect(tickGame(game)).toEqual([])
    expect(game.pacman.x).toBe(x)
  })
})

describe('determinism (fixed tick, FPS-independent, seeded PRNG)', () => {
  const SCRIPT: ReadonlyArray<[tick: number, dir: Direction]> = [
    [5, 'up'],
    [30, 'down'],
    [80, 'left'],
    [150, 'right'],
    [151, 'up'],
    [300, 'left'],
    [450, 'down'],
  ]
  const TOTAL_TICKS = 900

  function snapshot(game: GameState): unknown {
    return {
      score: game.score,
      pelletsRemaining: game.pelletsRemaining,
      lives: game.lives,
      status: game.status,
      pacman: { ...game.pacman },
      ghosts: game.ghosts.map((g) => ({ ...g })),
      mode: game.mode,
      modeTicksLeft: game.modeTicksLeft,
      frightenedTicksLeft: game.frightenedTicksLeft,
      ghostChain: game.ghostChain,
      rngState: game.rngState,
      pelletsEatenTotal: game.pelletsEatenTotal,
      ticksSinceLastPellet: game.ticksSinceLastPellet,
      freezeTicks: game.freezeTicks,
      eaten: [...game.eaten].sort(),
    }
  }

  /** Runs TOTAL_TICKS split into the given chunk sizes (simulating frames). */
  function scriptedRun(chunkSizes: number[], seed?: number): unknown {
    const game = seed === undefined ? createGame() : createGame(seed)
    const script = new Map(SCRIPT)
    let tick = 0
    let chunk = 0
    while (tick < TOTAL_TICKS) {
      const size = Math.min(chunkSizes[chunk % chunkSizes.length], TOTAL_TICKS - tick)
      chunk++
      for (let i = 0; i < size; i++) {
        const dir = script.get(tick)
        if (dir) setPendingDirection(game.pacman, dir)
        tickGame(game)
        tick++
      }
    }
    return snapshot(game)
  }

  it('same tick count gives the identical full-world state regardless of frame chunking', () => {
    const oneByOne = scriptedRun([1])
    const bigFrames = scriptedRun([60])
    const ragged = scriptedRun([1, 3, 7, 2, 13, 40])
    expect(bigFrames).toEqual(oneByOne)
    expect(ragged).toEqual(oneByOne)
  })

  it('two identical runs are deep-equal (no hidden nondeterminism)', () => {
    expect(scriptedRun([7])).toEqual(scriptedRun([7]))
  })

  it('a different PRNG seed is allowed to diverge', () => {
    // Sanity check that the seed actually feeds the simulation.
    const a = scriptedRun([1], 1) as { rngState: number }
    const b = scriptedRun([1], 2) as { rngState: number }
    expect(a.rngState).not.toBe(b.rngState)
  })
})
