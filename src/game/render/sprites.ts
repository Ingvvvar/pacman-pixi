import { Graphics } from 'pixi.js'
import { TILE_SIZE } from '../core/constants'
import type { Direction } from '../core/direction'

const PACMAN_COLOR = 0xffe600
/** Classic Pacman is drawn larger than one tile. */
const PACMAN_RADIUS = TILE_SIZE * 0.8
/** Max mouth half-angle (fully open), radians. */
const MOUTH_MAX_HALF_ANGLE = Math.PI / 4
/** One open-close cycle per this many tiles travelled (waka rate). */
const MOUTH_CYCLE_TILES = 0.5

const ROTATIONS: Record<Direction, number> = {
  right: 0,
  down: Math.PI / 2,
  left: Math.PI,
  up: -Math.PI / 2,
}

export interface PacmanSprite {
  view: Graphics
  /** x/y are interpolated positions in tile units; distance drives the mouth. */
  update(x: number, y: number, dir: Direction, distanceTravelled: number): void
}

/** One fruit look per LEVELS row (level 5+ reuses the last). */
export type FruitKind = 'cherry' | 'strawberry' | 'orange' | 'apple' | 'melon'

export const FRUIT_KINDS: readonly FruitKind[] = ['cherry', 'strawberry', 'orange', 'apple', 'melon']

export function fruitKindForLevel(level: number): FruitKind {
  return FRUIT_KINDS[Math.min(level - 1, FRUIT_KINDS.length - 1)]
}

/** Redraws the fruit graphics as the given kind (simple recognizable shapes). */
export function drawFruit(fruit: Graphics, kind: FruitKind): void {
  fruit.clear()
  switch (kind) {
    case 'cherry':
      fruit
        .moveTo(0, -3.2)
        .lineTo(-2.2, 0.8)
        .moveTo(0, -3.2)
        .lineTo(2.4, 1.6)
        .stroke({ width: 0.9, color: 0x00a800 })
        .circle(-2.2, 1.6, 2.1)
        .circle(2.4, 2.4, 2.1)
        .fill(0xff0000)
      break
    case 'strawberry':
      fruit
        .moveTo(0, -3.4)
        .lineTo(0, -2)
        .stroke({ width: 0.9, color: 0x00a800 })
        .poly([-3, -1.5, 3, -1.5, 0, 3.8])
        .fill(0xff2a2a)
        .circle(-1.2, -0.4, 0.35)
        .circle(1.2, -0.4, 0.35)
        .circle(0, 1.4, 0.35)
        .fill(0xffe6e6)
      break
    case 'orange':
      fruit
        .circle(0, 0.6, 3)
        .fill(0xff9c1a)
        .rect(-0.5, -3.4, 1, 1.6)
        .fill(0x7a4a00)
        .ellipse(1.6, -2.8, 1.4, 0.7)
        .fill(0x00a800)
      break
    case 'apple':
      fruit
        .circle(0, 0.6, 3.1)
        .fill(0xd80000)
        .rect(-0.4, -3.6, 0.8, 1.8)
        .fill(0x7a4a00)
      break
    case 'melon':
      fruit.circle(0, 0.4, 3.4).fill(0x2fbf3f)
      for (const dx of [-2.2, -0.8, 0.6, 2]) {
        fruit.moveTo(dx, -2.4).lineTo(dx + 0.6, 3.2).stroke({ width: 0.5, color: 0x1a7a26 })
      }
      break
  }
}

/** The bonus fruit; shown/hidden and re-skinned by fruit events. */
export function createFruitSprite(): Graphics {
  const fruit = new Graphics()
  drawFruit(fruit, 'cherry')
  fruit.visible = false
  return fruit
}

export function createPacmanSprite(): PacmanSprite {
  const view = new Graphics()

  let lastHalfAngle = -1
  const redraw = (halfAngle: number): void => {
    if (halfAngle === lastHalfAngle) return // frozen mouth (e.g. stopped): skip rebuild
    lastHalfAngle = halfAngle
    view
      .clear()
      .arc(0, 0, PACMAN_RADIUS, halfAngle, Math.PI * 2 - halfAngle)
      .lineTo(0, 0)
      .fill(PACMAN_COLOR)
  }
  redraw(0)

  const update = (x: number, y: number, dir: Direction, distanceTravelled: number): void => {
    view.position.set(x * TILE_SIZE, y * TILE_SIZE)
    view.rotation = ROTATIONS[dir]
    // Triangle wave 0 -> 1 -> 0 over one cycle: mouth opens and closes with distance,
    // so it freezes automatically while Pacman is stopped.
    const phase = (distanceTravelled % MOUTH_CYCLE_TILES) / MOUTH_CYCLE_TILES
    const openness = 1 - Math.abs(2 * phase - 1)
    redraw(MOUTH_MAX_HALF_ANGLE * openness)
  }

  return { view, update }
}
