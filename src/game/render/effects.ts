import { Container, Graphics, Sprite, Text, Texture, type Renderer } from 'pixi.js'
import { TILE_SIZE } from '../core/constants'

// Floating score popups, particle bursts and the energizer ring flash.
// The emitter is a fixed pool of tinted sprites sharing one tiny circle
// texture — a hard cap, zero allocation per burst, one draw batch.

const POPUP_COLOR = 0x00ffff
const POPUP_LIFETIME_MS = 900
const POPUP_RISE_TILES = 0.8

const PARTICLE_POOL = 256
const RING_LIFETIME_MS = 450

export interface BurstOptions {
  count: number
  color: number
  /** Speed range, logical px/sec. */
  minSpeed: number
  maxSpeed: number
  lifeMs: number
  /** Particle radius scale (1 = base texture). */
  scale?: number
}

export const BURSTS = {
  pellet: { count: 3, color: 0xffd9a0, minSpeed: 10, maxSpeed: 26, lifeMs: 280, scale: 0.5 },
  energizer: { count: 20, color: 0xfff2b0, minSpeed: 25, maxSpeed: 70, lifeMs: 550, scale: 0.8 },
  ghost: { count: 14, color: 0xa9c0ff, minSpeed: 20, maxSpeed: 60, lifeMs: 500, scale: 0.8 },
  death: { count: 18, color: 0xffe600, minSpeed: 15, maxSpeed: 55, lifeMs: 650, scale: 0.9 },
} as const satisfies Record<string, BurstOptions>

interface ParticleState {
  sprite: Sprite
  vx: number
  vy: number
  ageMs: number
  lifeMs: number
  baseScale: number
}

export interface EffectsLayer {
  container: Container
  /** x/y in tile units; shows the points rising and fading out. */
  spawnScore(x: number, y: number, points: number): void
  /** Particle burst at tile-unit coordinates. */
  spawnBurst(x: number, y: number, options: BurstOptions): void
  /** Expanding ring flash (energizer pickup). */
  spawnRing(x: number, y: number, color?: number): void
  /** Currently animating particles (for the stress budget check). */
  activeParticles(): number
  /** Called once per render frame with real elapsed time. */
  update(deltaMS: number): void
}

export function createEffectsLayer(renderer: Renderer): EffectsLayer {
  const container = new Container()

  // --- particle pool ---
  // High-res texture: at resolution 1 a 2.2px circle is a 4x4 blob that the
  // ~4-6x letterbox scale smears into a square.
  const circleTexture: Texture = renderer.generateTexture({
    target: new Graphics().circle(0, 0, 2.2).fill(0xffffff),
    resolution: 8,
  })
  const free: ParticleState[] = []
  const live: ParticleState[] = []
  for (let i = 0; i < PARTICLE_POOL; i++) {
    const sprite = new Sprite(circleTexture)
    sprite.anchor.set(0.5)
    sprite.visible = false
    container.addChild(sprite)
    free.push({ sprite, vx: 0, vy: 0, ageMs: 0, lifeMs: 1, baseScale: 1 })
  }

  const spawnBurst = (x: number, y: number, options: BurstOptions): void => {
    for (let i = 0; i < options.count; i++) {
      const particle = free.pop()
      if (!particle) return // pool exhausted: silently drop (hard budget)
      const angle = Math.random() * Math.PI * 2
      const speed = options.minSpeed + Math.random() * (options.maxSpeed - options.minSpeed)
      particle.vx = Math.cos(angle) * speed
      particle.vy = Math.sin(angle) * speed
      particle.ageMs = 0
      particle.lifeMs = options.lifeMs * (0.7 + Math.random() * 0.6)
      particle.baseScale = options.scale ?? 1
      particle.sprite.position.set(x * TILE_SIZE, y * TILE_SIZE)
      particle.sprite.tint = options.color
      particle.sprite.alpha = 1
      particle.sprite.scale.set(particle.baseScale)
      particle.sprite.visible = true
      live.push(particle)
    }
  }

  // --- rings ---
  const rings: { view: Graphics; ageMs: number }[] = []
  const spawnRing = (x: number, y: number, color = 0xffffff): void => {
    const view = new Graphics().circle(0, 0, 1).stroke({ width: 1.2, color })
    view.position.set(x * TILE_SIZE, y * TILE_SIZE)
    container.addChild(view)
    rings.push({ view, ageMs: 0 })
  }

  // --- score popups ---
  const popups: { text: Text; ageMs: number; baseY: number }[] = []
  const spawnScore = (x: number, y: number, points: number): void => {
    const text = new Text({
      text: String(points),
      style: { fontFamily: 'Courier New, monospace', fontWeight: 'bold', fontSize: 6, fill: POPUP_COLOR },
      // Crisp at the letterbox upscale (the scene scale is ~4x).
      resolution: 8,
    })
    text.anchor.set(0.5)
    text.position.set(x * TILE_SIZE, y * TILE_SIZE)
    container.addChild(text)
    popups.push({ text, ageMs: 0, baseY: y * TILE_SIZE })
  }

  const update = (deltaMS: number): void => {
    const dt = deltaMS / 1000
    for (let i = live.length - 1; i >= 0; i--) {
      const particle = live[i]
      particle.ageMs += deltaMS
      const progress = particle.ageMs / particle.lifeMs
      if (progress >= 1) {
        particle.sprite.visible = false
        live.splice(i, 1)
        free.push(particle)
        continue
      }
      particle.sprite.x += particle.vx * dt
      particle.sprite.y += particle.vy * dt
      particle.sprite.alpha = 1 - progress
      particle.sprite.scale.set(particle.baseScale * (1 - progress * 0.6))
    }

    for (let i = rings.length - 1; i >= 0; i--) {
      const ring = rings[i]
      ring.ageMs += deltaMS
      const progress = ring.ageMs / RING_LIFETIME_MS
      if (progress >= 1) {
        ring.view.destroy()
        rings.splice(i, 1)
        continue
      }
      ring.view.scale.set(1 + progress * 14)
      ring.view.alpha = 1 - progress
    }

    for (let i = popups.length - 1; i >= 0; i--) {
      const popup = popups[i]
      popup.ageMs += deltaMS
      const progress = popup.ageMs / POPUP_LIFETIME_MS
      if (progress >= 1) {
        popup.text.destroy()
        popups.splice(i, 1)
        continue
      }
      popup.text.y = popup.baseY - progress * POPUP_RISE_TILES * TILE_SIZE
      popup.text.alpha = 1 - progress * progress
    }
  }

  return { container, spawnScore, spawnBurst, spawnRing, activeParticles: () => live.length, update }
}
