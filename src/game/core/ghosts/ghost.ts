// Ghost state and movement/AI. Pure logic — no Pixi/DOM.
//
// Statuses: 'house' (bouncing, not released) -> 'exiting' (scripted path out
// through the door) -> 'active' (grid AI) -> 'eaten' (eyes racing home via
// grid AI) -> 'entering' (scripted descent into the house) -> 'exiting' ...

import {
  EATEN_SPEED,
  GHOST_HOUSE,
  GHOST_SPEED,
  HOUSE_BOUNCE_SPEED,
  levelConfig,
  LOGIC_HZ,
  RESTRICTED_UP_TILES,
} from '../constants'
import { DIRECTION_VECTORS, opposite, type Direction } from '../direction'
import { advanceToCenter, atTileCenter, currentTile, isDirWalkable } from '../grid'
import type { Maze, TilePos } from '../maze'
import type { PacmanState } from '../pacman'
import { nextIntBelow } from '../prng'
import { chaseTarget, distanceSq, SCATTER_TARGETS, type GhostName } from './targets'

export type GhostStatus = 'house' | 'exiting' | 'active' | 'eaten' | 'entering'

export interface GhostState {
  name: GhostName
  /** Tile units; tile (col, row) is centered at (col + 0.5, row + 0.5). */
  x: number
  y: number
  dir: Direction
  status: GhostStatus
  frightened: boolean
  /** Set on mode switches; consumed at the start of the next tick. */
  reverseQueued: boolean
}

/** The world slice ghosts read/write; GameState satisfies it structurally. */
export interface GhostWorld {
  maze: Maze
  mode: 'scatter' | 'chase'
  /** Current level: ghost/frightened speeds come from the level table. */
  level: number
  /** Seeded PRNG state; advanced by frightened direction draws. */
  rngState: number
  frightenedTicksLeft: number
  pacman: PacmanState
  /** Fixed order: blinky, pinky, inky, clyde. */
  ghosts: GhostState[]
}

/** Both tiles under the door corridor entry; eyes arriving here start descending. */
const HOUSE_ENTRY_ROW = 11
const HOUSE_ENTRY_COLS = [13, 14]
/** Eyes navigate toward this tile (left of the two entry tiles). */
const HOUSE_ENTRY_TARGET: TilePos = { col: 13, row: HOUSE_ENTRY_ROW }

/** Classic decision priority; also the tie-breaker (up > left > down > right). */
const CHOICE_ORDER: readonly Direction[] = ['up', 'left', 'down', 'right']

export function createGhosts(): GhostState[] {
  const ghost = (name: GhostName, x: number, y: number, dir: Direction, status: GhostStatus): GhostState => ({
    name,
    x,
    y,
    dir,
    status,
    frightened: false,
    reverseQueued: false,
  })
  return [
    ghost('blinky', GHOST_HOUSE.doorX, GHOST_HOUSE.exitY, 'left', 'active'),
    ghost('pinky', GHOST_HOUSE.slotX.pinky, GHOST_HOUSE.centerY, 'down', 'house'),
    ghost('inky', GHOST_HOUSE.slotX.inky, GHOST_HOUSE.centerY, 'up', 'house'),
    ghost('clyde', GHOST_HOUSE.slotX.clyde, GHOST_HOUSE.centerY, 'up', 'house'),
  ]
}

function isRestrictedUp(tile: TilePos): boolean {
  return RESTRICTED_UP_TILES.some((t) => t.col === tile.col && t.row === tile.row)
}

/**
 * Picks the next direction at a tile center. `target === null` means
 * frightened: a uniform draw from the shared seeded PRNG (world.rngState
 * advances — draws happen in ghost processing order).
 */
export function chooseDirection(ghost: GhostState, world: GhostWorld, target: TilePos | null): Direction {
  const tile = currentTile(ghost)
  const banned = opposite(ghost.dir)
  const candidates: Direction[] = []
  for (const dir of CHOICE_ORDER) {
    if (dir === banned) continue
    if (!isDirWalkable(world.maze, tile, dir)) continue
    if (dir === 'up' && ghost.status === 'active' && !ghost.frightened && isRestrictedUp(tile)) continue
    candidates.push(dir)
  }
  if (candidates.length === 0) return banned // dead end: the way back is always walkable
  if (candidates.length === 1) return candidates[0]

  if (target === null) {
    const draw = nextIntBelow(world.rngState, candidates.length)
    world.rngState = draw.state
    return candidates[draw.value]
  }

  let best = candidates[0]
  let bestDist = Infinity
  for (const dir of candidates) {
    const { dx, dy } = DIRECTION_VECTORS[dir]
    // Raw (unwrapped) coordinates: the targeting metric ignores the tunnel,
    // like the original.
    const dist = distanceSq({ col: tile.col + dx, row: tile.row + dy }, target)
    if (dist < bestDist) {
      // Strict <, so ties resolve to the earliest candidate in CHOICE_ORDER.
      bestDist = dist
      best = dir
    }
  }
  return best
}

function targetFor(ghost: GhostState, world: GhostWorld): TilePos | null {
  if (ghost.status === 'eaten') return HOUSE_ENTRY_TARGET
  if (ghost.frightened) return null
  if (world.mode === 'scatter') return SCATTER_TARGETS[ghost.name]
  return chaseTarget(ghost.name, {
    pacmanTile: currentTile(world.pacman),
    pacmanDir: world.pacman.dir,
    blinkyTile: currentTile(world.ghosts[0]),
    selfTile: currentTile(ghost),
  })
}

/**
 * Moves toward (tx, ty) axis-by-axis (x first), snapping exactly on arrival.
 * Used by the scripted house paths, which ignore walls (the door). Returns
 * true once the ghost stands exactly on the target.
 */
function moveTowards(ghost: GhostState, tx: number, ty: number, step: number): boolean {
  if (ghost.x !== tx) {
    const sign = Math.sign(tx - ghost.x)
    const dist = Math.abs(tx - ghost.x)
    const s = Math.min(step, dist)
    ghost.x = s === dist ? tx : ghost.x + sign * s
    ghost.dir = sign > 0 ? 'right' : 'left'
  } else if (ghost.y !== ty) {
    const sign = Math.sign(ty - ghost.y)
    const dist = Math.abs(ty - ghost.y)
    const s = Math.min(step, dist)
    ghost.y = s === dist ? ty : ghost.y + sign * s
    ghost.dir = sign > 0 ? 'down' : 'up'
  }
  return ghost.x === tx && ghost.y === ty
}

function tickHouseBounce(ghost: GhostState): void {
  const step = HOUSE_BOUNCE_SPEED / LOGIC_HZ
  const minY = GHOST_HOUSE.centerY - 0.5
  const maxY = GHOST_HOUSE.centerY + 0.5
  const y = ghost.y + (ghost.dir === 'down' ? step : -step)
  if (y >= maxY) {
    ghost.y = maxY
    ghost.dir = 'up'
  } else if (y <= minY) {
    ghost.y = minY
    ghost.dir = 'down'
  } else {
    ghost.y = y
  }
}

function tickExiting(ghost: GhostState): void {
  // Slide to the door column (inside the house), then rise through the door.
  const arrived = moveTowards(ghost, GHOST_HOUSE.doorX, GHOST_HOUSE.exitY, GHOST_SPEED / LOGIC_HZ)
  if (arrived) {
    ghost.status = 'active'
    ghost.dir = 'left' // classic: ghosts leave the house heading left
  }
}

function tickEntering(ghost: GhostState): void {
  const step = EATEN_SPEED / LOGIC_HZ
  if (ghost.y !== GHOST_HOUSE.centerY) {
    // Slide over the door center, then descend into the house.
    moveTowards(ghost, GHOST_HOUSE.doorX, GHOST_HOUSE.centerY, step)
    return
  }
  const arrived = moveTowards(ghost, GHOST_HOUSE.slotX[ghost.name], GHOST_HOUSE.centerY, step)
  if (arrived) {
    // Revived: exits in the current wave mode, never frightened — even if
    // the frightened timer is still running (energizer eaten while eyes).
    ghost.status = 'exiting'
  }
}

function tickGrid(ghost: GhostState, world: GhostWorld): void {
  if (ghost.reverseQueued) {
    // Mode-switch reversal applies immediately, even mid-tile; the tile
    // behind is always walkable (the ghost just came from it).
    ghost.dir = opposite(ghost.dir)
    ghost.reverseQueued = false
  }
  const config = levelConfig(world.level)
  const speed = ghost.status === 'eaten' ? EATEN_SPEED : ghost.frightened ? config.frightenedSpeed : config.ghostSpeed
  let remaining = speed / LOGIC_HZ
  while (remaining > 0) {
    if (atTileCenter(ghost)) {
      const tile = currentTile(ghost)
      if (ghost.status === 'eaten' && tile.row === HOUSE_ENTRY_ROW && HOUSE_ENTRY_COLS.includes(tile.col)) {
        ghost.status = 'entering'
        return
      }
      ghost.dir = chooseDirection(ghost, world, targetFor(ghost, world))
    }
    remaining -= advanceToCenter(ghost, ghost.dir, remaining, world.maze.cols)
  }
}

/** Advances one ghost by exactly one fixed logic tick. Deterministic: no dt. */
export function tickGhost(ghost: GhostState, world: GhostWorld): void {
  switch (ghost.status) {
    case 'house':
      tickHouseBounce(ghost)
      return
    case 'exiting':
      tickExiting(ghost)
      return
    case 'entering':
      tickEntering(ghost)
      return
    case 'active':
    case 'eaten':
      tickGrid(ghost, world)
  }
}
