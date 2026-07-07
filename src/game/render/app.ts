import { Application, Container, type Ticker } from 'pixi.js'
import { gameBridge } from '../bridge'
import { GRID_COLS, GRID_ROWS, LOGIC_HZ, MAX_FRAME_MS, TILE_SIZE } from '../core/constants'
import { createGame, tickGame } from '../core/gameState'
import { lerp, lerpWrapped } from '../core/interpolate'
import { tileKey } from '../core/maze'
import { setPendingDirection } from '../core/pacman'
import { attachKeyboardInput } from './input'
import { createMazeLayer } from './mazeRenderer'
import { createPacmanSprite } from './sprites'

/** Logical scene size in pixels (the maze grid at TILE_SIZE). */
export const SCENE_WIDTH = GRID_COLS * TILE_SIZE
export const SCENE_HEIGHT = GRID_ROWS * TILE_SIZE

const TICK_MS = 1000 / LOGIC_HZ

export interface GameApp {
  app: Application
  /** Root of the letterboxed scene; all game layers live inside. */
  scene: Container
  destroy(): void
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

  const scene = new Container()
  app.stage.addChild(scene)

  const game = createGame()
  const mazeLayer = createMazeLayer(game.maze)
  scene.addChild(mazeLayer.container)
  const pacman = createPacmanSprite()
  scene.addChild(pacman.view)

  const detachInput = attachKeyboardInput((dir) => setPendingDirection(game.pacman, dir))

  // Fixed-tick loop with an accumulator; render interpolates between the last
  // two ticks, so logic stays deterministic regardless of the render FPS.
  let accumulator = 0
  let prevX = game.pacman.x
  let prevY = game.pacman.y

  const gameLoop = (ticker: Ticker): void => {
    // Cap the elapsed time and drop the excess: returning from a background
    // tab must not fast-forward hundreds of ticks in one frame.
    accumulator += Math.min(ticker.deltaMS, MAX_FRAME_MS)
    while (accumulator >= TICK_MS) {
      accumulator -= TICK_MS
      prevX = game.pacman.x
      prevY = game.pacman.y
      for (const event of tickGame(game)) {
        const key = tileKey(event.pos)
        mazeLayer.pellets.get(key)?.destroy()
        mazeLayer.pellets.delete(key)
        gameBridge.emit('scoreChanged', event.score)
        gameBridge.emit('pelletsChanged', event.pelletsRemaining)
      }
    }
    const alpha = accumulator / TICK_MS
    pacman.update(
      // x wraps through the tunnel: lerp the short way, never across the map.
      lerpWrapped(prevX, game.pacman.x, alpha, GRID_COLS),
      lerp(prevY, game.pacman.y, alpha),
      game.pacman.dir,
      game.pacman.distanceTravelled,
    )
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

  return { app, scene, destroy }
}
