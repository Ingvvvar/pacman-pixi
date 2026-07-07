// Pacman state and grid-aligned movement. Pure logic — no Pixi/DOM.
//
// Coordinates are continuous, in tile units: the center of tile (col, row)
// is at (col + 0.5, row + 0.5). Movement advances in segments that end
// exactly on tile centers (positions are snapped there), so turn/stop
// decisions are made at exact centers regardless of the per-tick step size —
// no epsilon comparisons anywhere.

import { LOGIC_HZ, PACMAN_BASE_SPEED, PACMAN_SPAWN_TILE } from './constants'
import { DIRECTION_VECTORS, opposite, type Direction } from './direction'
import { isWalkableForPacman, tileAt, type Maze, type TilePos } from './maze'

export interface PacmanState {
  /** Tile units; tile (col, row) is centered at (col + 0.5, row + 0.5). */
  x: number
  y: number
  dir: Direction
  /** Buffered turn request; applied at the next tile center where it is walkable. */
  pendingDir: Direction | null
  moving: boolean
  /** Total tiles travelled; drives the mouth animation in the render layer. */
  distanceTravelled: number
}

/** Distance covered in one logic tick, in tiles. */
export const PACMAN_STEP = PACMAN_BASE_SPEED / LOGIC_HZ

export function createPacman(): PacmanState {
  return {
    // Classic spawn: centered on the boundary between the spawn tile and its
    // right neighbour, i.e. halfway between centers col+0.5 and col+1.5.
    x: PACMAN_SPAWN_TILE.col + 1,
    y: PACMAN_SPAWN_TILE.row + 0.5,
    dir: 'left',
    pendingDir: null,
    moving: true,
    distanceTravelled: 0,
  }
}

export function setPendingDirection(state: PacmanState, dir: Direction): void {
  state.pendingDir = dir
}

/** The tile Pacman's center is currently in. */
export function currentTile(state: PacmanState): TilePos {
  return { col: Math.floor(state.x), row: Math.floor(state.y) }
}

function atTileCenter(state: PacmanState): boolean {
  return (state.x - 0.5) % 1 === 0 && (state.y - 0.5) % 1 === 0
}

function canMove(maze: Maze, tile: TilePos, dir: Direction): boolean {
  const { dx, dy } = DIRECTION_VECTORS[dir]
  return isWalkableForPacman(tileAt(maze, tile.col + dx, tile.row + dy))
}

/**
 * Next tile-center coordinate strictly ahead of `p` along sign `d` (+1/-1).
 * Centers live at k + 0.5; the returned value is exact (k + 0.5 floats are
 * exact in binary), which is what makes center snapping drift-free.
 */
function centerAhead(p: number, d: number): number {
  const t = p - 0.5 // centers are integers in t-space
  const nextT = d > 0 ? (Number.isInteger(t) ? t + 1 : Math.ceil(t)) : Number.isInteger(t) ? t - 1 : Math.floor(t)
  return nextT + 0.5
}

function wrapFloat(p: number, span: number): number {
  return ((p % span) + span) % span
}

/** Advances Pacman by exactly one fixed logic tick. Deterministic: no dt. */
export function tickPacman(state: PacmanState, maze: Maze): void {
  let remaining = PACMAN_STEP

  while (remaining > 0) {
    // A 180° reversal applies immediately, even mid-tile (classic behaviour).
    if (state.moving && state.pendingDir === opposite(state.dir)) {
      state.dir = state.pendingDir
      state.pendingDir = null
    }

    if (atTileCenter(state)) {
      const tile = currentTile(state)
      if (state.pendingDir && canMove(maze, tile, state.pendingDir)) {
        state.dir = state.pendingDir
        state.pendingDir = null
        state.moving = true
      }
      if (!canMove(maze, tile, state.dir)) {
        state.moving = false
      }
    }
    if (!state.moving) return

    // Move up to the next tile center, then loop to decide there.
    const { dx, dy } = DIRECTION_VECTORS[state.dir]
    if (dx !== 0) {
      const target = centerAhead(state.x, dx)
      const dist = Math.abs(target - state.x)
      const step = Math.min(remaining, dist)
      // Snap to the exact center when we reach it: kills float drift per tile.
      state.x = step === dist ? target : state.x + dx * step
      state.x = wrapFloat(state.x, maze.cols) // tunnel teleport
      remaining -= step
      state.distanceTravelled += step
    } else {
      const target = centerAhead(state.y, dy)
      const dist = Math.abs(target - state.y)
      const step = Math.min(remaining, dist)
      state.y = step === dist ? target : state.y + dy * step
      remaining -= step
      state.distanceTravelled += step
    }
  }
}
