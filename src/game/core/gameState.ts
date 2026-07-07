// Game state: the full state machine, score, lives, levels, pellets, fruit,
// ghosts, collisions and the fixed logic tick. Pure logic — no Pixi/DOM.
// The render layer forwards TickEvents to the bridge. All randomness flows
// through the seeded PRNG state (never Math.random), so a run is a pure
// function of (seed, input script).

import {
  DYING_TICKS,
  DEFAULT_SEED,
  ENERGIZER_SCORE,
  EXTRA_LIFE_SCORE,
  FRUIT_POS,
  FRUIT_SPAWN_PELLETS,
  FRUIT_TICKS,
  GAME_OVER_TICKS,
  GHOST_SCORES,
  LEVEL_COMPLETE_TICKS,
  levelConfig,
  PELLET_SCORE,
  READY_TICKS,
  STARTING_LIVES,
} from './constants'
import { currentTile } from './grid'
import { createGhosts, tickGhost, type GhostState } from './ghosts/ghost'
import { createModeState, frightenGhosts, tickModes } from './ghosts/modes'
import { tickHouse } from './ghosts/house'
import type { GhostName } from './ghosts/targets'
import { parseMaze, tileKey, TILE, type Maze, type TilePos } from './maze'
import { createPacman, tickPacman, type PacmanState } from './pacman'

export type DotKind = 'pellet' | 'energizer'

/**
 * MENU -> READY (2s) -> PLAYING <-> PAUSED -> DYING -> (READY | GAME_OVER)
 * -> LEVEL_COMPLETE -> READY; GAME_OVER falls back to MENU on a timer.
 */
export type GameStatus = 'menu' | 'ready' | 'playing' | 'paused' | 'dying' | 'gameOver' | 'levelComplete'

/** Rare, discrete events produced by a logic tick or a command. */
export type TickEvent =
  | {
      type: 'pelletEaten'
      pos: TilePos
      kind: DotKind
      /** Running totals so listeners never need to reach back into the state. */
      score: number
      pelletsRemaining: number
    }
  | { type: 'ghostEaten'; ghost: GhostName; pos: TilePos; ghostScore: number; score: number }
  | { type: 'pacmanDied'; lives: number }
  | { type: 'statusChanged'; status: GameStatus }
  | { type: 'levelChanged'; level: number }
  | { type: 'scoreChanged'; score: number }
  | { type: 'livesChanged'; lives: number }
  | { type: 'extraLife'; lives: number }
  | { type: 'fruitSpawned' }
  | { type: 'fruitExpired' }
  | { type: 'fruitEaten'; fruitScore: number; score: number }

export interface GameState {
  maze: Maze
  pacman: PacmanState
  /** Fixed order: blinky, pinky, inky, clyde — tick, PRNG draws and collision
   *  checks all follow this order. */
  ghosts: GhostState[]
  /** Keys (see tileKey) of dots already eaten. */
  eaten: Set<string>
  score: number
  lives: number
  level: number
  /** Pellets AND energizers still on the board. */
  pelletsRemaining: number
  // Ghost mode scheduling (see ghosts/modes.ts).
  mode: 'scatter' | 'chase'
  modeTicksLeft: number
  frightenedTicksLeft: number
  ghostChain: number
  /** Seeded PRNG state; the only source of randomness in core. */
  rngState: number
  // House release bookkeeping (see ghosts/house.ts).
  pelletsEatenTotal: number
  ticksSinceLastPellet: number
  status: GameStatus
  /** Countdown for the timed statuses (ready/dying/gameOver/levelComplete). */
  statusTicks: number
  /** 0 = no fruit on the board. */
  fruitTicksLeft: number
  /** How many of FRUIT_SPAWN_PELLETS thresholds already fired this level. */
  fruitsSpawned: number
  /** The 10k bonus life: once per run; reset by startGame. */
  extraLifeAwarded: boolean
}

/** The two tiles under the fruit sprite (it straddles a tile boundary). */
const FRUIT_TILES: TilePos[] = [
  { col: Math.floor(FRUIT_POS.x) - 1, row: Math.floor(FRUIT_POS.y) },
  { col: Math.floor(FRUIT_POS.x), row: Math.floor(FRUIT_POS.y) },
]

export function createGame(seed: number = DEFAULT_SEED): GameState {
  const maze = parseMaze()
  return {
    maze,
    pacman: createPacman(),
    ghosts: createGhosts(),
    eaten: new Set(),
    score: 0,
    lives: STARTING_LIVES,
    level: 1,
    pelletsRemaining: maze.pellets.length + maze.energizers.length,
    ...createModeState(),
    rngState: seed | 0,
    pelletsEatenTotal: 0,
    ticksSinceLastPellet: 0,
    status: 'menu',
    statusTicks: 0,
    fruitTicksLeft: 0,
    fruitsSpawned: 0,
    extraLifeAwarded: false,
  }
}

function setStatus(game: GameState, status: GameStatus, ticks: number): TickEvent {
  game.status = status
  game.statusTicks = ticks
  return { type: 'statusChanged', status }
}

/** Positions/modes restart; an active fruit disappears (thresholds persist). */
function resetPositions(game: GameState): void {
  game.pacman = createPacman()
  game.ghosts = createGhosts()
  Object.assign(game, createModeState())
  game.ticksSinceLastPellet = 0
  game.fruitTicksLeft = 0
}

/** Fresh board for a (re)started level; score/lives are untouched. */
function resetLevel(game: GameState): void {
  game.eaten.clear()
  game.pelletsRemaining = game.maze.pellets.length + game.maze.energizers.length
  game.pelletsEatenTotal = 0
  game.fruitsSpawned = 0
  resetPositions(game)
}

// --- Commands (driven by the UI / keyboard through the render layer) ---

/** Starts a fresh run. Valid from the menu and from the game-over screen. */
export function startGame(game: GameState): TickEvent[] {
  if (game.status !== 'menu' && game.status !== 'gameOver') return []
  game.score = 0
  game.lives = STARTING_LIVES
  game.level = 1
  game.extraLifeAwarded = false
  resetLevel(game)
  return [
    { type: 'scoreChanged', score: 0 },
    { type: 'livesChanged', lives: game.lives },
    { type: 'levelChanged', level: game.level },
    setStatus(game, 'ready', READY_TICKS),
  ]
}

export function togglePause(game: GameState): TickEvent[] {
  if (game.status === 'playing') return [setStatus(game, 'paused', 0)]
  if (game.status === 'paused') return [setStatus(game, 'playing', 0)]
  return []
}

/** Abandons the run (progress is lost; a new run starts via startGame). */
export function quitToMenu(game: GameState): TickEvent[] {
  if (game.status !== 'paused' && game.status !== 'gameOver') return []
  return [setStatus(game, 'menu', 0)]
}

// --- Scoring ---

function addScore(game: GameState, points: number): TickEvent[] {
  game.score += points
  if (!game.extraLifeAwarded && game.score >= EXTRA_LIFE_SCORE) {
    game.extraLifeAwarded = true
    game.lives++
    return [{ type: 'extraLife', lives: game.lives }]
  }
  return []
}

function eatDotAt(game: GameState, pos: TilePos): TickEvent[] {
  const tile = game.maze.tiles[pos.row][pos.col]
  if (tile !== TILE.PELLET && tile !== TILE.ENERGIZER) return []
  const key = tileKey(pos)
  if (game.eaten.has(key)) return []

  game.eaten.add(key)
  const kind: DotKind = tile === TILE.ENERGIZER ? 'energizer' : 'pellet'
  const bonus = addScore(game, kind === 'energizer' ? ENERGIZER_SCORE : PELLET_SCORE)
  game.pelletsRemaining--
  game.pelletsEatenTotal++
  game.ticksSinceLastPellet = 0
  if (kind === 'energizer') frightenGhosts(game, levelConfig(game.level).frightenedTicks)
  return [
    { type: 'pelletEaten', pos, kind, score: game.score, pelletsRemaining: game.pelletsRemaining },
    ...bonus,
  ]
}

// --- Fruit ---

function tickFruit(game: GameState, pacmanTile: TilePos): TickEvent[] {
  const events: TickEvent[] = []
  if (game.fruitTicksLeft > 0) {
    game.fruitTicksLeft--
    if (game.fruitTicksLeft === 0) events.push({ type: 'fruitExpired' })
  }
  if (
    game.fruitsSpawned < FRUIT_SPAWN_PELLETS.length &&
    game.pelletsEatenTotal >= FRUIT_SPAWN_PELLETS[game.fruitsSpawned]
  ) {
    game.fruitsSpawned++
    game.fruitTicksLeft = FRUIT_TICKS
    events.push({ type: 'fruitSpawned' })
  }
  if (game.fruitTicksLeft > 0 && FRUIT_TILES.some((t) => t.col === pacmanTile.col && t.row === pacmanTile.row)) {
    game.fruitTicksLeft = 0
    const fruitScore = levelConfig(game.level).fruitScore
    const bonus = addScore(game, fruitScore)
    events.push({ type: 'fruitEaten', fruitScore, score: game.score }, ...bonus)
  }
  return events
}

// --- Timed statuses ---

function tickTimedStatus(game: GameState): TickEvent[] {
  game.statusTicks--
  if (game.statusTicks > 0) return []
  switch (game.status) {
    case 'ready':
      return [setStatus(game, 'playing', 0)]
    case 'dying':
      if (game.lives > 0) {
        resetPositions(game)
        return [setStatus(game, 'ready', READY_TICKS)]
      }
      return [setStatus(game, 'gameOver', GAME_OVER_TICKS)]
    case 'levelComplete':
      game.level++
      resetLevel(game)
      return [{ type: 'levelChanged', level: game.level }, setStatus(game, 'ready', READY_TICKS)]
    case 'gameOver':
      return [setStatus(game, 'menu', 0)]
    default:
      return []
  }
}

function sameTile(a: TilePos, b: TilePos): boolean {
  return a.col === b.col && a.row === b.row
}

/** Advances the game by exactly one fixed logic tick. Deterministic: no dt. */
export function tickGame(game: GameState): TickEvent[] {
  switch (game.status) {
    case 'menu':
    case 'paused':
      return [] // fully inert: no world, no timers
    case 'ready':
    case 'dying':
    case 'gameOver':
    case 'levelComplete':
      return tickTimedStatus(game)
    case 'playing':
      break
  }

  const events: TickEvent[] = []

  // 1. Pacman moves and eats (dots, then fruit). One tick moves well under a
  //    tile, so checking the final tile cannot skip anything.
  const pacmanPrevTile = currentTile(game.pacman)
  tickPacman(game.pacman, game.maze, levelConfig(game.level).pacmanSpeed)
  const pacmanTile = currentTile(game.pacman)
  events.push(...eatDotAt(game, pacmanTile))
  events.push(...tickFruit(game, pacmanTile))

  // 2. Timers and house releases.
  tickModes(game)
  tickHouse(game)

  // 3. Ghosts, in fixed order (blinky -> pinky -> inky -> clyde): movement,
  //    frightened PRNG draws and the collision check all happen per ghost
  //    inside this single loop, so the order is pinned in one place.
  for (const ghost of game.ghosts) {
    const ghostPrevTile = currentTile(ghost)
    tickGhost(ghost, game)
    if (ghost.status !== 'active') continue // eyes/house/scripts never collide

    const ghostTile = currentTile(ghost)
    const touched =
      sameTile(ghostTile, pacmanTile) ||
      // Swapped tiles within one tick: the classic arcade would miss this
      // (pass-through bug); we deliberately do not.
      (sameTile(ghostPrevTile, pacmanTile) && sameTile(ghostTile, pacmanPrevTile))
    if (!touched) continue

    if (ghost.frightened) {
      const ghostScore = GHOST_SCORES[Math.min(game.ghostChain, GHOST_SCORES.length - 1)]
      game.ghostChain++
      ghost.status = 'eaten'
      ghost.frightened = false
      const bonus = addScore(game, ghostScore)
      events.push({ type: 'ghostEaten', ghost: ghost.name, pos: ghostTile, ghostScore, score: game.score }, ...bonus)
    } else {
      game.lives--
      events.push({ type: 'pacmanDied', lives: game.lives })
      events.push(setStatus(game, 'dying', DYING_TICKS))
      break // death interrupts the tick; later-order ghosts are not processed
    }
  }

  // 4. Level cleared? Death wins when both land in the same tick (classic):
  //    this check only runs if the collision loop left us alive.
  if (game.status === 'playing' && game.pelletsRemaining === 0) {
    events.push(setStatus(game, 'levelComplete', LEVEL_COMPLETE_TICKS))
  }

  return events
}
