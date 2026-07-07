// Pacman state and grid-aligned movement. Pure logic — no Pixi/DOM.
// Movement mechanics (exact center snapping, no epsilons) live in grid.ts.

import { LOGIC_HZ, PACMAN_BASE_SPEED, PACMAN_SPAWN_TILE } from './constants'
import { opposite, type Direction } from './direction'
import { advanceToCenter, atTileCenter, currentTile, isDirWalkable } from './grid'
import type { Maze } from './maze'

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

/** Advances Pacman by exactly one fixed logic tick. Deterministic: no dt.
 *  Speed comes from the level table (see constants.LEVELS). */
export function tickPacman(state: PacmanState, maze: Maze, speedTilesPerSec: number = PACMAN_BASE_SPEED): void {
  let remaining = speedTilesPerSec / LOGIC_HZ

  while (remaining > 0) {
    // A 180° reversal applies immediately, even mid-tile (classic behaviour).
    if (state.moving && state.pendingDir === opposite(state.dir)) {
      state.dir = state.pendingDir
      state.pendingDir = null
    }

    if (atTileCenter(state)) {
      const tile = currentTile(state)
      if (state.pendingDir && isDirWalkable(maze, tile, state.pendingDir)) {
        state.dir = state.pendingDir
        state.pendingDir = null
        state.moving = true
      }
      if (!isDirWalkable(maze, tile, state.dir)) {
        state.moving = false
      }
    }
    if (!state.moving) return

    const step = advanceToCenter(state, state.dir, remaining, maze.cols)
    remaining -= step
    state.distanceTravelled += step
  }
}
