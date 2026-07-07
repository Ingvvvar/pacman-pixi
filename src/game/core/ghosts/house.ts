// Ghost-house release logic: per-ghost pellet thresholds plus a starvation
// fallback timer. Pure logic; GameState satisfies the world slice structurally.

import { HOUSE_EXIT_FALLBACK_TICKS, HOUSE_EXIT_PELLETS } from '../constants'
import type { GhostState } from './ghost'

export interface HouseWorld {
  /** Fixed order: blinky, pinky, inky, clyde — also the release order. */
  ghosts: GhostState[]
  pelletsEatenTotal: number
  /** Reset by gameState on every pellet, and here on every release. */
  ticksSinceLastPellet: number
}

/** Releases at most one ghost per doorway: the next may only start exiting
 *  once the previous one is fully out. */
export function tickHouse(world: HouseWorld): void {
  world.ticksSinceLastPellet++
  if (world.ghosts.some((ghost) => ghost.status === 'exiting')) return
  const next = world.ghosts.find((ghost) => ghost.status === 'house')
  if (!next) return
  const threshold = HOUSE_EXIT_PELLETS[next.name]
  if (world.pelletsEatenTotal >= threshold || world.ticksSinceLastPellet >= HOUSE_EXIT_FALLBACK_TICKS) {
    next.status = 'exiting'
    world.ticksSinceLastPellet = 0
  }
}
