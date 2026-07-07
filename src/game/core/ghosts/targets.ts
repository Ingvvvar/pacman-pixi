// Chase/scatter targeting for the four ghosts. Pure functions, no state.

import { DIRECTION_VECTORS, type Direction } from '../direction'
import type { TilePos } from '../maze'

export type GhostName = 'blinky' | 'pinky' | 'inky' | 'clyde'

/** Fixed processing order everywhere: tick, PRNG draws, collision checks. */
export const GHOST_ORDER: readonly GhostName[] = ['blinky', 'pinky', 'inky', 'clyde']

/**
 * Classic corner targets; deliberately outside the map — they are only
 * points for the distance metric, never positions to reach.
 */
export const SCATTER_TARGETS: Record<GhostName, TilePos> = {
  blinky: { col: 25, row: -2 },
  pinky: { col: 2, row: -2 },
  inky: { col: 27, row: 33 },
  clyde: { col: 0, row: 33 },
}

export interface ChaseContext {
  pacmanTile: TilePos
  pacmanDir: Direction
  blinkyTile: TilePos
  selfTile: TilePos
}

export function distanceSq(a: TilePos, b: TilePos): number {
  const dc = a.col - b.col
  const dr = a.row - b.row
  return dc * dc + dr * dr
}

function ahead(tile: TilePos, dir: Direction, tiles: number): TilePos {
  const { dx, dy } = DIRECTION_VECTORS[dir]
  return { col: tile.col + dx * tiles, row: tile.row + dy * tiles }
}

export function chaseTarget(name: GhostName, ctx: ChaseContext): TilePos {
  switch (name) {
    case 'blinky':
      return ctx.pacmanTile
    case 'pinky':
      // Straight 4 ahead; the arcade's "up also shifts 4 left" overflow bug
      // is intentionally not reproduced.
      return ahead(ctx.pacmanTile, ctx.pacmanDir, 4)
    case 'inky': {
      const pivot = ahead(ctx.pacmanTile, ctx.pacmanDir, 2)
      return { col: 2 * pivot.col - ctx.blinkyTile.col, row: 2 * pivot.row - ctx.blinkyTile.row }
    }
    case 'clyde':
      // Strictly farther than 8 tiles: chase; otherwise retreat to the corner.
      return distanceSq(ctx.selfTile, ctx.pacmanTile) > 64 ? ctx.pacmanTile : SCATTER_TARGETS.clyde
  }
}
