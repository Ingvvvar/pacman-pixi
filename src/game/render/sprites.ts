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

/** The bonus fruit (a cherry pair); shown/hidden by fruit events. */
export function createFruitSprite(): Graphics {
  const fruit = new Graphics()
  // Stems meeting at the top, then two berries.
  fruit
    .moveTo(0, -3.2)
    .lineTo(-2.2, 0.8)
    .moveTo(0, -3.2)
    .lineTo(2.4, 1.6)
    .stroke({ width: 0.9, color: 0x00a800 })
    .circle(-2.2, 1.6, 2.1)
    .circle(2.4, 2.4, 2.1)
    .fill(0xff0000)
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
