// Global ghost-mode scheduler: scatter/chase waves and the frightened timer.
// Pure logic operating on a world slice; GameState satisfies it structurally.

import { CHASE_TICKS, SCATTER_TICKS } from '../constants'
import type { GhostState } from './ghost'

export interface ModeState {
  mode: 'scatter' | 'chase'
  modeTicksLeft: number
  /** 0 = not frightened. While > 0 the wave timer is paused (classic). */
  frightenedTicksLeft: number
  /** Ghosts eaten during the current frightened period (index into GHOST_SCORES). */
  ghostChain: number
}

export interface ModeWorld extends ModeState {
  ghosts: GhostState[]
}

export function createModeState(): ModeState {
  return { mode: 'scatter', modeTicksLeft: SCATTER_TICKS, frightenedTicksLeft: 0, ghostChain: 0 }
}

/** Advances the wave/frightened timers by one tick. */
export function tickModes(world: ModeWorld): void {
  if (world.frightenedTicksLeft > 0) {
    world.frightenedTicksLeft--
    if (world.frightenedTicksLeft === 0) {
      for (const ghost of world.ghosts) ghost.frightened = false
    }
    return // wave timer paused while frightened runs
  }
  world.modeTicksLeft--
  if (world.modeTicksLeft > 0) return
  world.mode = world.mode === 'scatter' ? 'chase' : 'scatter'
  world.modeTicksLeft = world.mode === 'scatter' ? SCATTER_TICKS : CHASE_TICKS
  for (const ghost of world.ghosts) {
    // Only free-roaming ghosts reverse; eyes keep racing home, house/exiting
    // ghosts follow their scripts.
    if (ghost.status === 'active') ghost.reverseQueued = true
  }
}

/** Energizer eaten: frighten the free-roaming ghosts and reset the eat chain.
 *  Duration comes from the level table (shorter on later levels). */
export function frightenGhosts(world: ModeWorld, durationTicks: number): void {
  world.frightenedTicksLeft = durationTicks
  world.ghostChain = 0
  for (const ghost of world.ghosts) {
    // Eaten ghosts stay eyes and later revive NON-frightened even if the
    // timer still runs; house/exiting ghosts are unaffected (simplification).
    if (ghost.status === 'active') {
      ghost.frightened = true
      ghost.reverseQueued = true
    }
  }
}
