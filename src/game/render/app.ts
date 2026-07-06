import { Application, Graphics } from 'pixi.js'
import { GRID_COLS, GRID_ROWS, TILE_SIZE } from '../core/constants'

/** Visual scale of the logical grid (proper letterbox scaling comes with phase 2). */
const RENDER_SCALE = 3

export const CANVAS_WIDTH = GRID_COLS * TILE_SIZE * RENDER_SCALE
export const CANVAS_HEIGHT = GRID_ROWS * TILE_SIZE * RENDER_SCALE

/** Creates and initializes the Pixi application (async in v8). */
export async function createGameApp(): Promise<Application> {
  const app = new Application()
  await app.init({
    width: CANVAS_WIDTH,
    height: CANVAS_HEIGHT,
    background: '#000000',
    antialias: true,
    resolution: window.devicePixelRatio || 1,
    autoDensity: true,
  })

  // Placeholder frame so the mounted canvas is visible; the maze renderer replaces it in phase 2.
  const frame = new Graphics()
    .rect(1, 1, CANVAS_WIDTH - 2, CANVAS_HEIGHT - 2)
    .stroke({ width: 2, color: 0x2121de, alpha: 0.8 })
  app.stage.addChild(frame)

  return app
}
