import { Application, Container } from 'pixi.js'
import { GRID_COLS, GRID_ROWS, TILE_SIZE } from '../core/constants'
import { parseMaze } from '../core/maze'
import { createMazeLayer } from './mazeRenderer'

/** Logical scene size in pixels (the maze grid at TILE_SIZE). */
export const SCENE_WIDTH = GRID_COLS * TILE_SIZE
export const SCENE_HEIGHT = GRID_ROWS * TILE_SIZE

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

  const maze = parseMaze()
  scene.addChild(createMazeLayer(maze).container)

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
    app.renderer.off('resize', layout)
    app.destroy(true, { children: true })
  }

  return { app, scene, destroy }
}
