import { describe, expect, it } from 'vitest'
import {
  ENERGIZER_COUNT,
  ENERGIZER_SCORE,
  LOGIC_HZ,
  PACMAN_BASE_SPEED,
  PACMAN_SPAWN_TILE,
  PELLET_COUNT,
  PELLET_SCORE,
  STARTING_LIVES,
} from './constants'
import type { Direction } from './direction'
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

describe('createGame', () => {
  it('starts with classic initial state', () => {
    const game = createGame()
    expect(game.score).toBe(0)
    expect(game.lives).toBe(STARTING_LIVES)
    expect(game.pelletsRemaining).toBe(PELLET_COUNT + ENERGIZER_COUNT)
    expect(game.pacman.x).toBe(PACMAN_SPAWN_TILE.col + 1)
    expect(game.pacman.y).toBe(PACMAN_SPAWN_TILE.row + 0.5)
  })

  it('spawn tile holds no pellet: the first tick eats nothing', () => {
    const game = createGame()
    expect(tickGame(game)).toEqual([])
    expect(game.score).toBe(0)
  })
})

describe('eating pellets', () => {
  function gameOnRow5(): GameState {
    // Row 5 is a full pellet corridor; start centered on tile (20, 5).
    const game = createGame()
    game.pacman.x = 20.5
    game.pacman.y = 5.5
    game.pacman.dir = 'left'
    return game
  }

  it('eats a pellet per visited tile, scoring and decrementing the remainder', () => {
    const game = gameOnRow5()
    const events = run(game, ticksForTiles(2)) // visits tiles 20, 19, 18
    expect(events).toHaveLength(3)
    expect(events.every((e) => e.type === 'pelletEaten' && e.kind === 'pellet')).toBe(true)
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
    const events = run(game, ticksForTiles(2))
    expect(events).toEqual([])
    expect(game.score).toBe(scoreAfter)
  })

  it('eats an energizer for its higher score', () => {
    // Column 1 going up from row 4 passes pellet (1,4), energizer (1,3), pellet (1,2).
    const game = createGame()
    game.pacman.x = 1.5
    game.pacman.y = 4.5
    game.pacman.dir = 'up'
    const events = run(game, ticksForTiles(2))
    const energizers = events.filter((e) => e.kind === 'energizer')
    expect(energizers).toHaveLength(1)
    expect(energizers[0].pos).toEqual({ col: 1, row: 3 })
    expect(game.score).toBe(2 * PELLET_SCORE + ENERGIZER_SCORE)
  })
})

describe('determinism (fixed tick, FPS-independent)', () => {
  const SCRIPT: ReadonlyArray<[tick: number, dir: Direction]> = [
    [5, 'up'],
    [30, 'down'],
    [80, 'left'],
    [150, 'right'],
    [151, 'up'],
    [300, 'left'],
  ]
  const TOTAL_TICKS = 600

  function snapshot(game: GameState): unknown {
    return {
      score: game.score,
      pelletsRemaining: game.pelletsRemaining,
      lives: game.lives,
      pacman: { ...game.pacman },
      eaten: [...game.eaten].sort(),
    }
  }

  /** Runs TOTAL_TICKS split into the given chunk sizes (simulating frames). */
  function scriptedRun(chunkSizes: number[]): unknown {
    const game = createGame()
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

  it('same tick count gives the identical state regardless of frame chunking', () => {
    const oneByOne = scriptedRun([1])
    const bigFrames = scriptedRun([60])
    const ragged = scriptedRun([1, 3, 7, 2, 13, 40])
    expect(bigFrames).toEqual(oneByOne)
    expect(ragged).toEqual(oneByOne)
  })

  it('two identical runs are deep-equal (no hidden nondeterminism)', () => {
    expect(scriptedRun([7])).toEqual(scriptedRun([7]))
  })
})
