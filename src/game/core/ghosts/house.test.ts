import { describe, expect, it } from 'vitest'
import { HOUSE_EXIT_FALLBACK_TICKS, HOUSE_EXIT_PELLETS } from '../constants'
import { createGhosts } from './ghost'
import { tickHouse, type HouseWorld } from './house'

function makeWorld(overrides: Partial<HouseWorld> = {}): HouseWorld {
  return { ghosts: createGhosts(), pelletsEatenTotal: 0, ticksSinceLastPellet: 0, ...overrides }
}

describe('house releases', () => {
  it('releases pinky immediately (threshold 0), one ghost exiting at a time', () => {
    const world = makeWorld()
    tickHouse(world)
    const [, pinky, inky, clyde] = world.ghosts
    expect(pinky.status).toBe('exiting')
    expect(inky.status).toBe('house')
    expect(clyde.status).toBe('house')
    // Inky's threshold met, but pinky is still in the doorway: no release.
    world.pelletsEatenTotal = HOUSE_EXIT_PELLETS.inky
    tickHouse(world)
    expect(inky.status).toBe('house')
    // Once pinky is out, inky goes next.
    pinky.status = 'active'
    tickHouse(world)
    expect(inky.status).toBe('exiting')
    expect(clyde.status).toBe('house')
  })

  it('respects pellet thresholds in order pinky -> inky -> clyde', () => {
    const world = makeWorld()
    const [, pinky, inky, clyde] = world.ghosts
    pinky.status = 'active' // already out
    world.pelletsEatenTotal = HOUSE_EXIT_PELLETS.inky - 1
    tickHouse(world)
    expect(inky.status).toBe('house') // one pellet short
    world.pelletsEatenTotal = HOUSE_EXIT_PELLETS.clyde + 10
    tickHouse(world)
    expect(inky.status).toBe('exiting') // inky first even though clyde also qualifies
    expect(clyde.status).toBe('house')
  })

  it('falls back to a timer when no pellets are eaten', () => {
    const world = makeWorld()
    const [, pinky, inky] = world.ghosts
    pinky.status = 'active'
    world.pelletsEatenTotal = 0 // inky's threshold (30) not met
    for (let i = 0; i < HOUSE_EXIT_FALLBACK_TICKS - 1; i++) tickHouse(world)
    expect(inky.status).toBe('house')
    tickHouse(world)
    expect(inky.status).toBe('exiting')
    expect(world.ticksSinceLastPellet).toBe(0) // counter restarts after a release
  })
})
