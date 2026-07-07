import { describe, expect, it } from 'vitest'
import {
  DYING_TICKS,
  ENERGIZER_COUNT,
  ENERGIZER_SCORE,
  EXTRA_LIFE_SCORE,
  FRUIT_SPAWN_PELLETS,
  FRUIT_TICKS,
  GAME_OVER_TICKS,
  GHOST_HOUSE,
  LEVEL_COMPLETE_TICKS,
  levelConfig,
  LOGIC_HZ,
  PACMAN_BASE_SPEED,
  PACMAN_SPAWN_TILE,
  PELLET_COUNT,
  PELLET_SCORE,
  READY_TICKS,
  STARTING_LIVES,
} from './constants'
import type { Direction } from './direction'
import type { GhostState } from './ghosts/ghost'
import { tileKey } from './maze'
import { setPendingDirection } from './pacman'
import {
  createGame,
  quitToMenu,
  startGame,
  tickGame,
  togglePause,
  type GameState,
  type TickEvent,
} from './gameState'

function ticksForTiles(tiles: number): number {
  return (tiles * LOGIC_HZ) / PACMAN_BASE_SPEED
}

/** Runs n ticks, collecting all emitted events. */
function run(game: GameState, n: number): TickEvent[] {
  const events: TickEvent[] = []
  for (let i = 0; i < n; i++) events.push(...tickGame(game))
  return events
}

/** startGame + the READY pause: lands in 'playing' with a fresh world. */
function startPlaying(game: GameState): void {
  startGame(game)
  run(game, READY_TICKS)
  expect(game.status).toBe('playing')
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

/** Marks every dot as eaten except `keep`, adjusting the counters. */
function leaveOnePellet(game: GameState, keep: { col: number; row: number }): void {
  const keepKey = tileKey(keep)
  for (const pos of [...game.maze.pellets, ...game.maze.energizers]) {
    const key = tileKey(pos)
    if (key !== keepKey && !game.eaten.has(key)) game.eaten.add(key)
  }
  game.pelletsRemaining = 1
}

describe('createGame and the menu', () => {
  it('starts in the menu with a built but inert world', () => {
    const game = createGame()
    expect(game.status).toBe('menu')
    expect(game.level).toBe(1)
    expect(game.pelletsRemaining).toBe(PELLET_COUNT + ENERGIZER_COUNT)
    const x = game.pacman.x
    expect(tickGame(game)).toEqual([])
    expect(game.pacman.x).toBe(x) // nothing moves in the menu
  })

  it('startGame resets the run and passes through READY into PLAYING', () => {
    const game = createGame()
    const events = startGame(game)
    expect(game.status).toBe('ready')
    expect(events.some((e) => e.type === 'statusChanged' && e.status === 'ready')).toBe(true)
    expect(events.some((e) => e.type === 'levelChanged' && e.level === 1)).toBe(true)
    // READY does not tick the world.
    const modeTicksBefore = game.modeTicksLeft
    const pacX = game.pacman.x
    run(game, READY_TICKS - 1)
    expect(game.status).toBe('ready')
    expect(game.pacman.x).toBe(pacX)
    expect(game.modeTicksLeft).toBe(modeTicksBefore)
    run(game, 1)
    expect(game.status).toBe('playing')
  })

  it('startGame is a no-op outside menu/gameOver', () => {
    const game = createGame()
    startPlaying(game)
    const score = game.score
    expect(startGame(game)).toEqual([])
    expect(game.status).toBe('playing')
    expect(game.score).toBe(score)
  })
})

describe('pause', () => {
  function snapshotWorld(game: GameState): string {
    return JSON.stringify({
      pac: game.pacman,
      ghosts: game.ghosts,
      mode: game.mode,
      modeTicksLeft: game.modeTicksLeft,
      frightenedTicksLeft: game.frightenedTicksLeft,
      fruitTicksLeft: game.fruitTicksLeft,
      score: game.score,
    })
  }

  it('freezes EVERYTHING: world, wave/frightened/fruit timers', () => {
    const game = createGame()
    startPlaying(game)
    run(game, 30)
    game.frightenedTicksLeft = 100
    game.fruitTicksLeft = 200
    togglePause(game)
    expect(game.status).toBe('paused')
    const frozen = snapshotWorld(game)
    expect(run(game, 120)).toEqual([])
    expect(snapshotWorld(game)).toBe(frozen)
    togglePause(game)
    expect(game.status).toBe('playing')
    run(game, 1)
    expect(snapshotWorld(game)).not.toBe(frozen) // resumed
  })

  it('toggles only between playing and paused', () => {
    const game = createGame()
    expect(togglePause(game)).toEqual([]) // menu: no-op
    startGame(game)
    expect(togglePause(game)).toEqual([]) // ready: no-op
    expect(game.status).toBe('ready')
  })

  it('quitToMenu leaves paused (and gameOver) for the menu, else no-op', () => {
    const game = createGame()
    startPlaying(game)
    expect(quitToMenu(game)).toEqual([]) // playing: no-op
    togglePause(game)
    quitToMenu(game)
    expect(game.status).toBe('menu')
    expect(tickGame(game)).toEqual([]) // inert again
  })
})

describe('eating pellets', () => {
  function gameOnRow5(): GameState {
    // Row 5 is a full pellet corridor; start centered on tile (20, 5).
    const game = createGame()
    startPlaying(game)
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
    expect(events[2].score).toBe(3 * PELLET_SCORE)
  })

  it('never eats the same pellet twice', () => {
    const game = gameOnRow5()
    run(game, ticksForTiles(2))
    const scoreAfter = game.score
    setPendingDirection(game.pacman, 'right') // reverse back over eaten tiles
    expect(pelletEvents(run(game, ticksForTiles(2)))).toEqual([])
    expect(game.score).toBe(scoreAfter)
  })

  it('eats an energizer for its higher score and frightens per level duration', () => {
    const game = createGame()
    startPlaying(game)
    parkGhosts(game)
    placePacman(game, 1.5, 4.5, 'up')
    const events = pelletEvents(run(game, ticksForTiles(2)))
    expect(events.filter((e) => e.kind === 'energizer')).toHaveLength(1)
    expect(game.score).toBe(2 * PELLET_SCORE + ENERGIZER_SCORE)
    // Frightened duration comes from the level table.
    expect(game.frightenedTicksLeft).toBeGreaterThan(levelConfig(1).frightenedTicks - ticksForTiles(2))
    expect(game.frightenedTicksLeft).toBeLessThanOrEqual(levelConfig(1).frightenedTicks)
  })
})

describe('collisions (processing order: blinky -> pinky -> inky -> clyde)', () => {
  it('same-tile contact with a normal ghost kills pacman and freezes the world', () => {
    const game = createGame()
    startPlaying(game)
    parkGhosts(game)
    placePacman(game, 10.5, 5.5, 'left')
    placeGhost(game, 0, 10.7, 5.5, 'left')
    const events = run(game, 1)
    expect(events.some((e) => e.type === 'pacmanDied' && e.lives === STARTING_LIVES - 1)).toBe(true)
    expect(game.status).toBe('dying')
    const frozenX = game.pacman.x
    run(game, 5)
    expect(game.pacman.x).toBe(frozenX)
  })

  it('swapping tiles in one tick also collides (no classic pass-through bug)', () => {
    const game = createGame()
    startPlaying(game)
    parkGhosts(game)
    placePacman(game, 10.05, 5.5, 'left')
    placeGhost(game, 0, 9.95, 5.5, 'right')
    run(game, 1)
    expect(game.status).toBe('dying')
  })

  it('eating frightened ghosts scores the growing chain', () => {
    const game = createGame()
    startPlaying(game)
    parkGhosts(game)
    placePacman(game, 10.5, 5.5, 'left')
    game.frightenedTicksLeft = 600
    placeGhost(game, 0, 10.6, 5.5, 'left', { frightened: true })
    placeGhost(game, 1, 10.4, 5.5, 'right', { frightened: true })
    const events = run(game, 1)
    const eaten = events.filter((e) => e.type === 'ghostEaten')
    expect(eaten.map((e) => e.type === 'ghostEaten' && e.ghost)).toEqual(['blinky', 'pinky'])
    expect(game.ghostChain).toBe(2)
    expect(game.score).toBe(PELLET_SCORE + 200 + 400)
    expect(game.status).toBe('playing')
  })

  it('one tick, frightened ghost EARLIER in order + normal later: both events fire', () => {
    const game = createGame()
    startPlaying(game)
    parkGhosts(game)
    placePacman(game, 10.5, 5.5, 'left')
    game.frightenedTicksLeft = 600
    placeGhost(game, 0, 10.6, 5.5, 'left', { frightened: true })
    placeGhost(game, 3, 10.4, 5.5, 'right')
    const events = run(game, 1)
    expect(events.some((e) => e.type === 'ghostEaten' && e.ghost === 'blinky')).toBe(true)
    expect(events.some((e) => e.type === 'pacmanDied')).toBe(true)
    expect(game.score).toBe(PELLET_SCORE + 200)
    expect(game.status).toBe('dying')
  })

  it('one tick, normal ghost EARLIER: death stops processing, frightened survives', () => {
    const game = createGame()
    startPlaying(game)
    parkGhosts(game)
    placePacman(game, 10.5, 5.5, 'left')
    game.frightenedTicksLeft = 600
    placeGhost(game, 0, 10.4, 5.5, 'right')
    placeGhost(game, 1, 10.6, 5.5, 'left', { frightened: true })
    const events = run(game, 1)
    expect(events.some((e) => e.type === 'ghostEaten')).toBe(false)
    expect(game.ghosts[1].status).toBe('active')
    expect(game.score).toBe(PELLET_SCORE)
    expect(game.status).toBe('dying')
  })

  it('eaten ghosts (eyes) pass through pacman without colliding', () => {
    const game = createGame()
    startPlaying(game)
    parkGhosts(game)
    placePacman(game, 10.5, 5.5, 'left')
    placeGhost(game, 0, 10.5, 5.5, 'left', { status: 'eaten' })
    run(game, 1)
    expect(game.status).toBe('playing')
  })
})

describe('death, respawn and game over', () => {
  function killPacman(game: GameState): void {
    placePacman(game, 10.5, 5.5, 'left')
    placeGhost(game, 0, 10.5, 5.5, 'left')
    tickGame(game)
    expect(game.status).toBe('dying')
  }

  it('death goes through DYING into a fresh READY, keeping score and eaten pellets', () => {
    const game = createGame()
    startPlaying(game)
    parkGhosts(game)
    placePacman(game, 20.5, 5.5, 'left')
    run(game, ticksForTiles(2))
    game.frightenedTicksLeft = 100
    game.fruitTicksLeft = 300 // an active fruit disappears on death
    killPacman(game)
    const scoreBefore = game.score
    const eatenBefore = game.eaten.size
    run(game, DYING_TICKS)
    expect(game.status).toBe('ready')
    expect(game.pacman.x).toBe(PACMAN_SPAWN_TILE.col + 1)
    expect(game.ghosts[0].status).toBe('active')
    expect(game.ghosts.slice(1).every((g) => g.status === 'house')).toBe(true)
    expect(game.mode).toBe('scatter')
    expect(game.frightenedTicksLeft).toBe(0)
    expect(game.fruitTicksLeft).toBe(0)
    expect(game.score).toBe(scoreBefore)
    expect(game.eaten.size).toBe(eatenBefore)
    expect(game.level).toBe(1) // death does not advance the level
    run(game, READY_TICKS)
    expect(game.status).toBe('playing')
  })

  it('zero lives: DYING -> GAME_OVER -> (timer) -> MENU', () => {
    const game = createGame()
    startPlaying(game)
    parkGhosts(game)
    game.lives = 1
    killPacman(game)
    run(game, DYING_TICKS)
    expect(game.status).toBe('gameOver')
    run(game, GAME_OVER_TICKS)
    expect(game.status).toBe('menu')
  })

  it('startGame works straight from gameOver (skipping the timer)', () => {
    const game = createGame()
    startPlaying(game)
    parkGhosts(game)
    game.lives = 1
    killPacman(game)
    run(game, DYING_TICKS)
    expect(game.status).toBe('gameOver')
    startGame(game)
    expect(game.status).toBe('ready')
    expect(game.lives).toBe(STARTING_LIVES)
    expect(game.score).toBe(0)
  })
})

describe('level complete', () => {
  it('last pellet -> LEVEL_COMPLETE -> next level with restored pellets, kept score/lives', () => {
    const game = createGame()
    startPlaying(game)
    parkGhosts(game)
    placePacman(game, 20.5, 5.5, 'left')
    leaveOnePellet(game, { col: 19, row: 5 })
    const events = run(game, ticksForTiles(2))
    expect(events.some((e) => e.type === 'statusChanged' && e.status === 'levelComplete')).toBe(true)
    const scoreBefore = game.score
    run(game, LEVEL_COMPLETE_TICKS)
    expect(game.level).toBe(2)
    expect(game.status).toBe('ready')
    expect(game.pelletsRemaining).toBe(PELLET_COUNT + ENERGIZER_COUNT)
    expect(game.eaten.size).toBe(0)
    expect(game.score).toBe(scoreBefore)
    expect(game.lives).toBe(STARTING_LIVES)
    run(game, READY_TICKS)
    expect(game.status).toBe('playing')
    // Level 2 tuning is live: frightened is shorter now.
    parkGhosts(game)
    placePacman(game, 1.5, 4.5, 'up')
    run(game, ticksForTiles(2))
    expect(game.frightenedTicksLeft).toBeGreaterThan(0)
    expect(game.frightenedTicksLeft).toBeLessThanOrEqual(levelConfig(2).frightenedTicks)
  })

  it('death beats the last pellet when both happen in one tick (classic)', () => {
    const game = createGame()
    startPlaying(game)
    parkGhosts(game)
    placePacman(game, 10.5, 5.5, 'left')
    leaveOnePellet(game, { col: 10, row: 5 }) // pacman is standing on the last pellet
    placeGhost(game, 0, 10.6, 5.5, 'left') // and a normal ghost hits him this same tick
    const events = run(game, 1)
    expect(game.status).toBe('dying') // death wins over levelComplete
    expect(events.some((e) => e.type === 'pacmanDied')).toBe(true)
    expect(events.some((e) => e.type === 'statusChanged' && e.status === 'levelComplete')).toBe(false)
    expect(game.pelletsRemaining).toBe(0) // the pellet WAS eaten and scored
    expect(game.score).toBe(PELLET_SCORE)
    // After the death pause the level completes on the first playing tick.
    run(game, DYING_TICKS + READY_TICKS)
    expect(game.status).toBe('playing')
    run(game, 1)
    expect(game.status).toBe('levelComplete')
    expect(game.lives).toBe(STARTING_LIVES - 1) // the life was genuinely lost
  })
})

describe('fruit', () => {
  function playingGame(): GameState {
    const game = createGame()
    startPlaying(game)
    parkGhosts(game)
    return game
  }

  it('spawns on the 70th and 170th pellet of the level, once each', () => {
    const game = playingGame()
    placePacman(game, 20.5, 5.5, 'left')
    game.pelletsEatenTotal = FRUIT_SPAWN_PELLETS[0] - 1
    const events = run(game, 1) // standing on a pellet: eaten on the first tick -> 70
    expect(events.some((e) => e.type === 'fruitSpawned')).toBe(true)
    expect(game.fruitTicksLeft).toBe(FRUIT_TICKS)
    expect(game.fruitsSpawned).toBe(1)
    // More pellets do not respawn it until the 170 threshold.
    const more = run(game, ticksForTiles(2))
    expect(more.some((e) => e.type === 'fruitSpawned')).toBe(false)
    game.pelletsEatenTotal = FRUIT_SPAWN_PELLETS[1] - 1
    const second = run(game, ticksForTiles(2))
    expect(second.some((e) => e.type === 'fruitSpawned')).toBe(true)
    expect(game.fruitsSpawned).toBe(2)
  })

  it('expires after its timer', () => {
    const game = playingGame()
    placePacman(game, 20.5, 5.5, 'left')
    game.pelletsEatenTotal = FRUIT_SPAWN_PELLETS[0] - 1
    run(game, 1) // standing on a pellet: spawn fires immediately
    expect(game.fruitTicksLeft).toBe(FRUIT_TICKS)
    // Fast-forward the tail of the timer (a full 9s run would let the
    // released ghosts legitimately kill the idle pacman first).
    game.fruitTicksLeft = 5
    placePacman(game, 1.5, 5.5, 'left') // far from the fruit
    const events = run(game, 10)
    expect(events.some((e) => e.type === 'fruitExpired')).toBe(true)
    expect(game.fruitTicksLeft).toBe(0)
  })

  it('is eaten under the house for the level score', () => {
    const game = playingGame()
    game.fruitTicksLeft = FRUIT_TICKS
    game.fruitsSpawned = 1
    placePacman(game, 11.5, 17.5, 'right') // row 17 corridor towards the fruit at (13..14, 17)
    const scoreBefore = game.score
    const events = run(game, ticksForTiles(3))
    const eaten = events.find((e) => e.type === 'fruitEaten')
    expect(eaten && eaten.type === 'fruitEaten' && eaten.fruitScore).toBe(levelConfig(1).fruitScore)
    expect(game.score).toBe(scoreBefore + levelConfig(1).fruitScore)
    expect(game.fruitTicksLeft).toBe(0)
    // No double eating while walking through the second fruit tile.
    expect(events.filter((e) => e.type === 'fruitEaten')).toHaveLength(1)
  })
})

describe('extra life', () => {
  it('awards one bonus life when the score crosses 10000, only once per run', () => {
    const game = createGame()
    startPlaying(game)
    parkGhosts(game)
    placePacman(game, 20.5, 5.5, 'left')
    game.score = EXTRA_LIFE_SCORE - PELLET_SCORE
    const events = run(game, ticksForTiles(1)) // one pellet crosses the line
    expect(events.some((e) => e.type === 'extraLife' && e.lives === STARTING_LIVES + 1)).toBe(true)
    expect(game.lives).toBe(STARTING_LIVES + 1)
    game.score = EXTRA_LIFE_SCORE * 2 // way past: no second award
    const more = run(game, ticksForTiles(1))
    expect(more.some((e) => e.type === 'extraLife')).toBe(false)
    expect(game.lives).toBe(STARTING_LIVES + 1)
  })

  it('is awarded again in the NEXT game: startGame resets the flag', () => {
    const game = createGame()
    for (let round = 0; round < 2; round++) {
      startGame(game)
      run(game, READY_TICKS)
      parkGhosts(game)
      placePacman(game, 20.5, 5.5, 'left')
      game.score = EXTRA_LIFE_SCORE - PELLET_SCORE
      const events = run(game, ticksForTiles(1))
      expect(events.some((e) => e.type === 'extraLife'), `round ${round}`).toBe(true)
      expect(game.lives).toBe(STARTING_LIVES + 1)
      // End the run through the real flow: force game over.
      game.lives = 1
      placeGhost(game, 0, game.pacman.x, game.pacman.y, 'left')
      run(game, 1 + DYING_TICKS)
      expect(game.status).toBe('gameOver')
    }
  })
})

describe('determinism (fixed tick, FPS-independent, seeded PRNG)', () => {
  type ScriptAction = Direction | 'pause' | 'resume'
  const SCRIPT: ReadonlyArray<[tick: number, action: ScriptAction]> = [
    [5, 'up'],
    [30, 'down'],
    [80, 'left'],
    [150, 'right'],
    [151, 'up'],
    [200, 'pause'],
    [260, 'resume'],
    [300, 'left'],
    [450, 'down'],
    [600, 'pause'],
    [601, 'resume'],
  ]
  const TOTAL_TICKS = 900

  function snapshot(game: GameState): unknown {
    return {
      score: game.score,
      pelletsRemaining: game.pelletsRemaining,
      lives: game.lives,
      status: game.status,
      statusTicks: game.statusTicks,
      level: game.level,
      pacman: { ...game.pacman },
      ghosts: game.ghosts.map((g) => ({ ...g })),
      mode: game.mode,
      modeTicksLeft: game.modeTicksLeft,
      frightenedTicksLeft: game.frightenedTicksLeft,
      ghostChain: game.ghostChain,
      rngState: game.rngState,
      pelletsEatenTotal: game.pelletsEatenTotal,
      ticksSinceLastPellet: game.ticksSinceLastPellet,
      fruitTicksLeft: game.fruitTicksLeft,
      fruitsSpawned: game.fruitsSpawned,
      extraLifeAwarded: game.extraLifeAwarded,
      eaten: [...game.eaten].sort(),
    }
  }

  /** Runs TOTAL_TICKS split into the given chunk sizes (simulating frames). */
  function scriptedRun(chunkSizes: number[], seed?: number): unknown {
    const game = seed === undefined ? createGame() : createGame(seed)
    startGame(game)
    const script = new Map(SCRIPT)
    let tick = 0
    let chunk = 0
    while (tick < TOTAL_TICKS) {
      const size = Math.min(chunkSizes[chunk % chunkSizes.length], TOTAL_TICKS - tick)
      chunk++
      for (let i = 0; i < size; i++) {
        const action = script.get(tick)
        if (action === 'pause' || action === 'resume') togglePause(game)
        else if (action) setPendingDirection(game.pacman, action)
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

  it('the fruit cycle (spawn -> eat) is chunking-independent', () => {
    const fruitRun = (chunkSizes: number[]): unknown => {
      const game = createGame()
      startGame(game)
      const runChunked = (total: number): void => {
        let done = 0
        let chunk = 0
        while (done < total) {
          const size = Math.min(chunkSizes[chunk % chunkSizes.length], total - done)
          chunk++
          for (let i = 0; i < size; i++) tickGame(game)
          done += size
        }
      }
      runChunked(READY_TICKS)
      parkGhosts(game)
      // Row 17 corridor (cols 9..18) leads straight over the fruit tiles.
      placePacman(game, 17.5, 17.5, 'left')
      game.fruitTicksLeft = FRUIT_TICKS
      game.fruitsSpawned = 1
      runChunked(300) // glides over the fruit and eats it on the way
      return snapshot(game)
    }
    expect(fruitRun([1])).toEqual(fruitRun([64]))
    expect(fruitRun([5, 17, 3])).toEqual(fruitRun([1]))
  })
})
