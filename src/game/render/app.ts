import { Application, Container, type Ticker } from 'pixi.js'
import { gameBridge } from '../bridge'
import {
  DEATH_FREEZE_TICKS,
  GRID_COLS,
  GRID_ROWS,
  LOGIC_HZ,
  MAX_FRAME_MS,
  TILE_SIZE,
} from '../core/constants'
import { createGame, tickGame, type GameState } from '../core/gameState'
import type { GhostState } from '../core/ghosts/ghost'
import { lerp, lerpWrapped } from '../core/interpolate'
import { tileKey } from '../core/maze'
import { setPendingDirection } from '../core/pacman'
import { attachKeyboardInput } from './input'
import { createGhostSprite, type GhostAppearance } from './ghostSprites'
import { createMazeLayer } from './mazeRenderer'
import { createPacmanSprite } from './sprites'

/** Logical scene size in pixels (the maze grid at TILE_SIZE). */
export const SCENE_WIDTH = GRID_COLS * TILE_SIZE
export const SCENE_HEIGHT = GRID_ROWS * TILE_SIZE

const TICK_MS = 1000 / LOGIC_HZ
/** Frightened ghosts flash white for the last two seconds. */
const FLASH_WINDOW_TICKS = 2 * LOGIC_HZ
const FLASH_PERIOD_TICKS = 16

export interface GameApp {
  app: Application
  /** Root of the letterboxed scene; all game layers live inside. */
  scene: Container
  /** Core game state (read-only for callers; the loop owns mutation). */
  game: GameState
  destroy(): void
}

function ghostAppearance(ghost: GhostState, frightenedTicksLeft: number): GhostAppearance {
  if (ghost.status === 'eaten' || ghost.status === 'entering') return 'eaten'
  if (!ghost.frightened) return 'normal'
  if (frightenedTicksLeft < FLASH_WINDOW_TICKS && Math.floor(frightenedTicksLeft / FLASH_PERIOD_TICKS) % 2 === 0) {
    return 'flash'
  }
  return 'frightened'
}

/** Creates and initializes the Pixi application (async in v8). */
export async function createGameApp(): Promise<GameApp> {
  const app = new Application()
  await app.init({
    resizeTo: window,
    background: '#000000',
    antialias: true,
    resolution: window.devicePixelRatio || 1,
    autoDensity: true,
  })

  if (import.meta.env.DEV) {
    // Expose for Pixi DevTools and debugging.
    ;(globalThis as Record<string, unknown>).__PIXI_APP__ = app
  }

  const game = createGame()

  const scene = new Container()
  app.stage.addChild(scene)

  const mazeLayer = createMazeLayer(game.maze)
  scene.addChild(mazeLayer.container)
  const pacman = createPacmanSprite()
  scene.addChild(pacman.view)
  const ghostSprites = game.ghosts.map((ghost) => createGhostSprite(ghost.name))
  for (const sprite of ghostSprites) scene.addChild(sprite.view)

  const detachInput = attachKeyboardInput((dir) => setPendingDirection(game.pacman, dir))

  // Fixed-tick loop with an accumulator; render interpolates between the last
  // two ticks, so logic stays deterministic regardless of the render FPS.
  let accumulator = 0
  const prev = {
    pacman: { x: game.pacman.x, y: game.pacman.y },
    ghosts: game.ghosts.map((g) => ({ x: g.x, y: g.y })),
  }
  const capturePrev = (): void => {
    prev.pacman.x = game.pacman.x
    prev.pacman.y = game.pacman.y
    game.ghosts.forEach((g, i) => {
      prev.ghosts[i].x = g.x
      prev.ghosts[i].y = g.y
    })
  }

  const gameLoop = (ticker: Ticker): void => {
    // Cap the elapsed time and drop the excess: returning from a background
    // tab must not fast-forward hundreds of ticks in one frame.
    accumulator += Math.min(ticker.deltaMS, MAX_FRAME_MS)
    while (accumulator >= TICK_MS) {
      accumulator -= TICK_MS
      capturePrev()
      for (const event of tickGame(game)) {
        switch (event.type) {
          case 'pelletEaten': {
            const key = tileKey(event.pos)
            mazeLayer.pellets.get(key)?.destroy()
            mazeLayer.pellets.delete(key)
            gameBridge.emit('scoreChanged', event.score)
            gameBridge.emit('pelletsChanged', event.pelletsRemaining)
            break
          }
          case 'ghostEaten':
            gameBridge.emit('scoreChanged', event.score)
            break
          case 'pacmanDied':
            gameBridge.emit('livesChanged', event.lives)
            break
          case 'statusChanged':
            gameBridge.emit('statusChanged', event.status)
            // Respawn teleports everyone; never interpolate across it.
            capturePrev()
            break
        }
      }
    }

    const alpha = accumulator / TICK_MS
    pacman.update(
      // x wraps through the tunnel: lerp the short way, never across the map.
      lerpWrapped(prev.pacman.x, game.pacman.x, alpha, GRID_COLS),
      lerp(prev.pacman.y, game.pacman.y, alpha),
      game.pacman.dir,
      game.pacman.distanceTravelled,
    )
    // Death animation: pacman shrinks away while the world is frozen.
    const scale = game.status === 'dying' ? Math.max(game.freezeTicks / DEATH_FREEZE_TICKS, 0) : 1
    pacman.view.scale.set(scale)

    game.ghosts.forEach((ghost, i) => {
      ghostSprites[i].update(
        lerpWrapped(prev.ghosts[i].x, ghost.x, alpha, GRID_COLS),
        lerp(prev.ghosts[i].y, ghost.y, alpha),
        ghost.dir,
        ghostAppearance(ghost, game.frightenedTicksLeft),
      )
    })
  }
  app.ticker.add(gameLoop)

  // Letterbox: uniform scale, centered; margins stay the stage background color.
  const layout = (): void => {
    const scale = Math.min(app.screen.width / SCENE_WIDTH, app.screen.height / SCENE_HEIGHT)
    scene.scale.set(scale)
    scene.position.set(
      (app.screen.width - SCENE_WIDTH * scale) / 2,
      (app.screen.height - SCENE_HEIGHT * scale) / 2,
    )
  }
  layout()
  app.renderer.on('resize', layout)

  const destroy = (): void => {
    detachInput()
    app.ticker.remove(gameLoop)
    app.renderer.off('resize', layout)
    app.destroy(true, { children: true })
  }

  return { app, scene, game, destroy }
}
