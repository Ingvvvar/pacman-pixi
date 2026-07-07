import { Container, Text } from 'pixi.js'
import { TILE_SIZE } from '../core/constants'

// Floating score popups (ghost/fruit points). Particles arrive with phase 6.
const POPUP_COLOR = 0x00ffff
const LIFETIME_MS = 900
const RISE_TILES = 0.8

export interface EffectsLayer {
  container: Container
  /** x/y in tile units; shows the points rising and fading out. */
  spawnScore(x: number, y: number, points: number): void
  /** Called once per render frame with real elapsed time. */
  update(deltaMS: number): void
}

export function createEffectsLayer(): EffectsLayer {
  const container = new Container()
  const active: { text: Text; ageMs: number; baseY: number }[] = []

  const spawnScore = (x: number, y: number, points: number): void => {
    const text = new Text({
      text: String(points),
      style: {
        fontFamily: 'Courier New, monospace',
        fontWeight: 'bold',
        fontSize: 6,
        fill: POPUP_COLOR,
      },
      // Crisp at the letterbox upscale (the scene scale is ~4x).
      resolution: 8,
    })
    text.anchor.set(0.5)
    text.position.set(x * TILE_SIZE, y * TILE_SIZE)
    container.addChild(text)
    active.push({ text, ageMs: 0, baseY: y * TILE_SIZE })
  }

  const update = (deltaMS: number): void => {
    for (let i = active.length - 1; i >= 0; i--) {
      const popup = active[i]
      popup.ageMs += deltaMS
      const progress = popup.ageMs / LIFETIME_MS
      if (progress >= 1) {
        popup.text.destroy()
        active.splice(i, 1)
        continue
      }
      popup.text.y = popup.baseY - progress * RISE_TILES * TILE_SIZE
      popup.text.alpha = 1 - progress * progress
    }
  }

  return { container, spawnScore, update }
}
