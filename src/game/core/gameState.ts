// Game state: score, lives, pellet bookkeeping, and the fixed logic tick.
// Pure logic — no Pixi/DOM. The render layer forwards TickEvents to the bridge.

import { ENERGIZER_SCORE, PELLET_SCORE, STARTING_LIVES } from './constants'
import { parseMaze, tileKey, TILE, type Maze, type TilePos } from './maze'
import { createPacman, currentTile, tickPacman, type PacmanState } from './pacman'

export type DotKind = 'pellet' | 'energizer'

/** Rare, discrete events produced by a logic tick, for the render/bridge layer. */
export interface TickEvent {
  type: 'pelletEaten'
  pos: TilePos
  kind: DotKind
  /** Running totals so listeners never need to reach back into the state. */
  score: number
  pelletsRemaining: number
}

export interface GameState {
  maze: Maze
  pacman: PacmanState
  /** Keys (see tileKey) of dots already eaten. */
  eaten: Set<string>
  score: number
  lives: number
  /** Pellets AND energizers still on the board. */
  pelletsRemaining: number
}

export function createGame(): GameState {
  const maze = parseMaze()
  return {
    maze,
    pacman: createPacman(),
    eaten: new Set(),
    score: 0,
    lives: STARTING_LIVES,
    pelletsRemaining: maze.pellets.length + maze.energizers.length,
  }
}

/** Advances the game by exactly one fixed logic tick. Deterministic: no dt. */
export function tickGame(game: GameState): TickEvent[] {
  tickPacman(game.pacman, game.maze)

  // One tick moves well under a tile, so checking the final tile cannot skip dots.
  const pos = currentTile(game.pacman)
  const tile = game.maze.tiles[pos.row][pos.col]
  if (tile !== TILE.PELLET && tile !== TILE.ENERGIZER) return []
  const key = tileKey(pos)
  if (game.eaten.has(key)) return []

  game.eaten.add(key)
  const kind: DotKind = tile === TILE.ENERGIZER ? 'energizer' : 'pellet'
  game.score += kind === 'energizer' ? ENERGIZER_SCORE : PELLET_SCORE
  game.pelletsRemaining--
  return [{ type: 'pelletEaten', pos, kind, score: game.score, pelletsRemaining: game.pelletsRemaining }]
}
