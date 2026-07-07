import { Container, Graphics } from 'pixi.js'
import { TILE_SIZE } from '../core/constants'
import { DIRECTION_VECTORS, type Direction } from '../core/direction'
import type { GhostName } from '../core/ghosts/targets'

const BODY_COLORS: Record<GhostName, number> = {
  blinky: 0xff0000,
  pinky: 0xffb8ff,
  inky: 0x00ffff,
  clyde: 0xffb852,
}
const FRIGHTENED_BODY = 0x2121ff
const FLASH_BODY = 0xdedeff
const FRIGHTENED_FACE = 0xffb8ae
const FLASH_FACE = 0xff0000
const EYE_WHITE = 0xffffff
const PUPIL = 0x2121de

/** Ghosts are drawn slightly larger than a tile, like Pacman. */
const R = TILE_SIZE * 0.8
const SKIRT_Y = R * 0.55

/** What the ghost currently looks like; 'eaten' renders eyes only. */
export type GhostAppearance = 'normal' | 'frightened' | 'flash' | 'eaten'

export interface GhostSprite {
  view: Container
  /** x/y are interpolated positions in tile units. */
  update(x: number, y: number, dir: Direction, appearance: GhostAppearance): void
}

export function createGhostSprite(name: GhostName): GhostSprite {
  const view = new Container()
  const body = new Graphics()
  const face = new Graphics()
  view.addChild(body, face)

  let drawnBody: GhostAppearance | null = null
  let drawnFace: string | null = null

  const drawBody = (appearance: GhostAppearance): void => {
    if (appearance === drawnBody) return
    drawnBody = appearance
    body.clear()
    if (appearance === 'eaten') return // eyes only
    const color =
      appearance === 'normal' ? BODY_COLORS[name] : appearance === 'flash' ? FLASH_BODY : FRIGHTENED_BODY
    body
      .moveTo(-R, R) // bottom-left, up the side, over the dome, down the other side
      .lineTo(-R, 0)
      .arc(0, 0, R, Math.PI, 0)
      .lineTo(R, R)
      // Skirt: three scallops back to the bottom-left corner.
      .lineTo((2 * R) / 3, SKIRT_Y)
      .lineTo(R / 3, R)
      .lineTo(0, SKIRT_Y)
      .lineTo(-R / 3, R)
      .lineTo((-2 * R) / 3, SKIRT_Y)
      .closePath()
      .fill(color)
  }

  const drawFace = (appearance: GhostAppearance, dir: Direction): void => {
    const key = `${appearance}:${appearance === 'frightened' || appearance === 'flash' ? '-' : dir}`
    if (key === drawnFace) return
    drawnFace = key
    face.clear()
    if (appearance === 'frightened' || appearance === 'flash') {
      // Scared face: dot eyes and a zigzag mouth, no gaze direction.
      const color = appearance === 'flash' ? FLASH_FACE : FRIGHTENED_FACE
      face.circle(-2.2, -1.8, 1.1).circle(2.2, -1.8, 1.1).fill(color)
      face
        .moveTo(-3.6, 2.6)
        .lineTo(-2.4, 1.4)
        .lineTo(-1.2, 2.6)
        .lineTo(0, 1.4)
        .lineTo(1.2, 2.6)
        .lineTo(2.4, 1.4)
        .lineTo(3.6, 2.6)
        .stroke({ width: 0.8, color })
      return
    }
    // Normal and eaten: white eyes with pupils looking along the direction.
    const { dx, dy } = DIRECTION_VECTORS[dir]
    const ex = dx * 0.9
    const ey = dy * 0.7
    face
      .ellipse(-2.4 + ex, -1.6 + ey, 1.9, 2.4)
      .ellipse(2.4 + ex, -1.6 + ey, 1.9, 2.4)
      .fill(EYE_WHITE)
    face
      .circle(-2.4 + dx * 1.8, -1.6 + dy * 1.9, 1)
      .circle(2.4 + dx * 1.8, -1.6 + dy * 1.9, 1)
      .fill(PUPIL)
  }

  const update = (x: number, y: number, dir: Direction, appearance: GhostAppearance): void => {
    view.position.set(x * TILE_SIZE, y * TILE_SIZE)
    drawBody(appearance)
    drawFace(appearance, dir)
  }

  return { view, update }
}
