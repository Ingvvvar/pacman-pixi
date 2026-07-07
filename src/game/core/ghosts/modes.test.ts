import { describe, expect, it } from 'vitest'
import { CHASE_TICKS, levelConfig, SCATTER_TICKS } from '../constants'
import { createGhosts } from './ghost'
import { createModeState, frightenGhosts, tickModes, type ModeWorld } from './modes'

const FRIGHTENED_TICKS = levelConfig(1).frightenedTicks

function makeWorld(): ModeWorld {
  return { ...createModeState(), ghosts: createGhosts() }
}

function run(world: ModeWorld, ticks: number): void {
  for (let i = 0; i < ticks; i++) tickModes(world)
}

describe('mode waves', () => {
  it('starts in scatter and alternates scatter/chase on the classic timings', () => {
    const world = makeWorld()
    expect(world.mode).toBe('scatter')
    run(world, SCATTER_TICKS)
    expect(world.mode).toBe('chase')
    run(world, CHASE_TICKS)
    expect(world.mode).toBe('scatter')
    run(world, SCATTER_TICKS)
    expect(world.mode).toBe('chase')
  })

  it('queues a reversal for active ghosts on a wave switch, not for house/eaten', () => {
    const world = makeWorld()
    world.ghosts[0].status = 'active'
    world.ghosts[1].status = 'eaten'
    // inky & clyde remain 'house'
    run(world, SCATTER_TICKS)
    expect(world.ghosts[0].reverseQueued).toBe(true)
    expect(world.ghosts[1].reverseQueued).toBe(false)
    expect(world.ghosts[2].reverseQueued).toBe(false)
  })
})

describe('frightened', () => {
  it('frightens active ghosts with a reversal; eaten and house ghosts are untouched', () => {
    const world = makeWorld()
    world.ghosts[1].status = 'eaten'
    frightenGhosts(world, FRIGHTENED_TICKS)
    expect(world.frightenedTicksLeft).toBe(FRIGHTENED_TICKS)
    expect(world.ghosts[0].frightened).toBe(true) // blinky is active
    expect(world.ghosts[0].reverseQueued).toBe(true)
    expect(world.ghosts[1].frightened).toBe(false) // eaten: stays eyes
    expect(world.ghosts[2].frightened).toBe(false) // house: unaffected (simplification)
  })

  it('pauses the wave timer while frightened runs (classic)', () => {
    const world = makeWorld()
    run(world, 100)
    const ticksLeftBefore = world.modeTicksLeft
    frightenGhosts(world, FRIGHTENED_TICKS)
    run(world, FRIGHTENED_TICKS - 1)
    expect(world.modeTicksLeft).toBe(ticksLeftBefore) // untouched during frightened
    expect(world.ghosts[0].frightened).toBe(true)
    run(world, 1) // frightened expires
    expect(world.frightenedTicksLeft).toBe(0)
    expect(world.ghosts[0].frightened).toBe(false)
    run(world, 1)
    expect(world.modeTicksLeft).toBe(ticksLeftBefore - 1) // wave timer resumed
  })

  it('a second energizer resets the timer and the eat chain', () => {
    const world = makeWorld()
    frightenGhosts(world, FRIGHTENED_TICKS)
    run(world, 200)
    world.ghostChain = 2
    frightenGhosts(world, FRIGHTENED_TICKS)
    expect(world.frightenedTicksLeft).toBe(FRIGHTENED_TICKS)
    expect(world.ghostChain).toBe(0)
  })
})
