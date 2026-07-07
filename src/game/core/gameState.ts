// Game state: score, lives, pellets, ghosts, collisions and the fixed logic
// tick. Pure logic — no Pixi/DOM. The render layer forwards TickEvents to the
// bridge. All randomness flows through the seeded PRNG state (never
// Math.random), so a run is a pure function of (seed, input script).

import {
  DEATH_FREEZE_TICKS,
  DEFAULT_SEED,
  ENERGIZER_SCORE,
  GHOST_SCORES,
  PELLET_SCORE,
  RESPAWN_FREEZE_TICKS,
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
 * Minimal status set for phase 4; phase 5 grows this into the full
 * MENU/READY/... machine — extending the union, not reworking the core.
 */
export type GameStatus = 'playing' | 'dying' | 'respawning' | 'gameOver'

/** Rare, discrete events produced by a logic tick, for the render/bridge layer. */
export type TickEvent =
  | {
      type: 'pelletEaten'
      pos: TilePos
      kind: DotKind
      /** Running totals so listeners never need to reach back into the state. */
      score: number
      pelletsRemaining: number
    }
  | { type: 'ghostEaten'; ghost: GhostName; ghostScore: number; score: number }
  | { type: 'pacmanDied'; lives: number }
  | { type: 'statusChanged'; status: GameStatus }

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
  /** Countdown for the dying/respawning freezes. */
  freezeTicks: number
}

export function createGame(seed: number = DEFAULT_SEED): GameState {
  const maze = parseMaze()
  return {
    maze,
    pacman: createPacman(),
    ghosts: createGhosts(),
    eaten: new Set(),
    score: 0,
    lives: STARTING_LIVES,
    pelletsRemaining: maze.pellets.length + maze.energizers.length,
    ...createModeState(),
    rngState: seed | 0,
    pelletsEatenTotal: 0,
    ticksSinceLastPellet: 0,
    status: 'playing',
    freezeTicks: 0,
  }
}

/** After a death: positions and modes restart, eaten pellets and score persist. */
function resetAfterDeath(game: GameState): void {
  game.pacman = createPacman()
  game.ghosts = createGhosts()
  Object.assign(game, createModeState())
  game.ticksSinceLastPellet = 0
}

function sameTile(a: TilePos, b: TilePos): boolean {
  return a.col === b.col && a.row === b.row
}

function eatDotAt(game: GameState, pos: TilePos): TickEvent[] {
  const tile = game.maze.tiles[pos.row][pos.col]
  if (tile !== TILE.PELLET && tile !== TILE.ENERGIZER) return []
  const key = tileKey(pos)
  if (game.eaten.has(key)) return []

  game.eaten.add(key)
  const kind: DotKind = tile === TILE.ENERGIZER ? 'energizer' : 'pellet'
  game.score += kind === 'energizer' ? ENERGIZER_SCORE : PELLET_SCORE
  game.pelletsRemaining--
  game.pelletsEatenTotal++
  game.ticksSinceLastPellet = 0
  if (kind === 'energizer') frightenGhosts(game)
  return [{ type: 'pelletEaten', pos, kind, score: game.score, pelletsRemaining: game.pelletsRemaining }]
}

/** Handles the dying/respawning freeze countdowns; the world stays still. */
function tickFrozen(game: GameState): TickEvent[] {
  game.freezeTicks--
  if (game.freezeTicks > 0) return []
  if (game.status === 'dying') {
    if (game.lives <= 0) {
      game.status = 'gameOver'
    } else {
      resetAfterDeath(game)
      game.status = 'respawning'
      game.freezeTicks = RESPAWN_FREEZE_TICKS
    }
  } else {
    game.status = 'playing'
  }
  return [{ type: 'statusChanged', status: game.status }]
}

/** Advances the game by exactly one fixed logic tick. Deterministic: no dt. */
export function tickGame(game: GameState): TickEvent[] {
  if (game.status === 'gameOver') return []
  if (game.status === 'dying' || game.status === 'respawning') return tickFrozen(game)

  const events: TickEvent[] = []

  // 1. Pacman moves and eats. One tick moves well under a tile, so checking
  //    the final tile cannot skip dots.
  const pacmanPrevTile = currentTile(game.pacman)
  tickPacman(game.pacman, game.maze)
  const pacmanTile = currentTile(game.pacman)
  events.push(...eatDotAt(game, pacmanTile))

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
      game.score += ghostScore
      ghost.status = 'eaten'
      ghost.frightened = false
      events.push({ type: 'ghostEaten', ghost: ghost.name, ghostScore, score: game.score })
    } else {
      game.lives--
      game.status = 'dying'
      game.freezeTicks = DEATH_FREEZE_TICKS
      events.push({ type: 'pacmanDied', lives: game.lives })
      events.push({ type: 'statusChanged', status: 'dying' })
      break // death interrupts the tick; later-order ghosts are not processed
    }
  }

  return events
}
