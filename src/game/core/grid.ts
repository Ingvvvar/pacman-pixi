// Grid movement helpers shared by Pacman and ghosts. Pure logic.
//
// Coordinates are continuous, in tile units: the center of tile (col, row)
// is at (col + 0.5, row + 0.5). Movement advances in segments that end
// exactly on tile centers (positions are snapped there), so decisions are
// made at exact centers regardless of step size — no epsilon comparisons.

import { DIRECTION_VECTORS, type Direction } from './direction'
import { isWalkableForPacman, tileAt, type Maze, type TilePos } from './maze'

export interface GridPos {
  x: number
  y: number
}

/** The tile the entity's center is currently in. */
export function currentTile(pos: GridPos): TilePos {
  return { col: Math.floor(pos.x), row: Math.floor(pos.y) }
}

export function atTileCenter(pos: GridPos): boolean {
  return (pos.x - 0.5) % 1 === 0 && (pos.y - 0.5) % 1 === 0
}

/** True when the neighbouring tile in `dir` is walkable (walls/door/house are not). */
export function isDirWalkable(maze: Maze, tile: TilePos, dir: Direction): boolean {
  const { dx, dy } = DIRECTION_VECTORS[dir]
  return isWalkableForPacman(tileAt(maze, tile.col + dx, tile.row + dy))
}

/**
 * Next tile-center coordinate strictly ahead of `p` along sign `d` (+1/-1).
 * Centers live at k + 0.5; the returned value is exact (k + 0.5 floats are
 * exact in binary), which is what makes center snapping drift-free.
 */
export function centerAhead(p: number, d: number): number {
  const t = p - 0.5 // centers are integers in t-space
  const nextT = d > 0 ? (Number.isInteger(t) ? t + 1 : Math.ceil(t)) : Number.isInteger(t) ? t - 1 : Math.floor(t)
  return nextT + 0.5
}

export function wrapFloat(p: number, span: number): number {
  return ((p % span) + span) % span
}

/**
 * Advances `pos` along `dir` by up to `remaining` tiles, stopping (with an
 * exact snap) at the next tile center. Wraps x through the tunnel.
 * Returns the distance actually moved.
 */
export function advanceToCenter(pos: GridPos, dir: Direction, remaining: number, cols: number): number {
  const { dx, dy } = DIRECTION_VECTORS[dir]
  if (dx !== 0) {
    const target = centerAhead(pos.x, dx)
    const dist = Math.abs(target - pos.x)
    const step = Math.min(remaining, dist)
    // Snap to the exact center when we reach it: kills float drift per tile.
    pos.x = step === dist ? target : pos.x + dx * step
    pos.x = wrapFloat(pos.x, cols) // tunnel teleport
    return step
  }
  const target = centerAhead(pos.y, dy)
  const dist = Math.abs(target - pos.y)
  const step = Math.min(remaining, dist)
  pos.y = step === dist ? target : pos.y + dy * step
  return step
}
