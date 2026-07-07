import { Container, Graphics } from 'pixi.js'
import { TILE_SIZE } from '../core/constants'
import { TILE, tileKey, type Maze, type TilePos } from '../core/maze'

// Classic palette; glow and line-traced walls arrive with phase 6 (polish).
// Walls are DRAWN white and tinted blue, so the level-complete flash can
// alternate the tint between blue and white (tint can only darken).
const WALL_COLOR = 0x2121de
const FLASH_COLOR = 0xffffff
const DOOR_COLOR = 0xffb8de
const PELLET_COLOR = 0xffb8ae
const PELLET_RADIUS = 1
const ENERGIZER_RADIUS = 3
const DOOR_HEIGHT = 2

export interface MazeLayer {
  container: Container
  /** Pellet/energizer graphics by "col,row" key; removed as they are eaten. */
  pellets: Map<string, Graphics>
  /** Recreates every dot (a new level starts). */
  resetPellets(): void
  /** Level-complete flash: walls toggle white/blue. */
  setWallsFlash(on: boolean): void
}

export function createMazeLayer(maze: Maze): MazeLayer {
  const container = new Container()

  // All walls in a SINGLE Graphics: adjacent rects merge into one geometry, so a
  // fractional letterbox scale cannot open hairline seams between tiles, and the
  // display list stays cheap.
  const walls = new Graphics()
  for (let row = 0; row < maze.rows; row++) {
    for (let col = 0; col < maze.cols; col++) {
      if (maze.tiles[row][col] === TILE.WALL) {
        walls.rect(col * TILE_SIZE, row * TILE_SIZE, TILE_SIZE, TILE_SIZE)
      }
    }
  }
  walls.fill(FLASH_COLOR) // white geometry ...
  walls.tint = WALL_COLOR // ... tinted blue (flash swaps the tint)
  container.addChild(walls)

  // The house door keeps its own color, so it lives outside the tinted walls.
  const door = new Graphics()
  for (let row = 0; row < maze.rows; row++) {
    for (let col = 0; col < maze.cols; col++) {
      if (maze.tiles[row][col] === TILE.DOOR) {
        // Thin horizontal bar, vertically centered in the tile.
        door.rect(col * TILE_SIZE, row * TILE_SIZE + (TILE_SIZE - DOOR_HEIGHT) / 2, TILE_SIZE, DOOR_HEIGHT)
      }
    }
  }
  door.fill(DOOR_COLOR)
  container.addChild(door)

  // Pellets and energizers are individual objects: removed one by one as eaten.
  const pellets = new Map<string, Graphics>()
  const addDot = (pos: TilePos, radius: number): void => {
    const dot = new Graphics().circle(0, 0, radius).fill(PELLET_COLOR)
    dot.position.set((pos.col + 0.5) * TILE_SIZE, (pos.row + 0.5) * TILE_SIZE)
    container.addChild(dot)
    pellets.set(tileKey(pos), dot)
  }
  const addAllDots = (): void => {
    for (const pos of maze.pellets) addDot(pos, PELLET_RADIUS)
    for (const pos of maze.energizers) addDot(pos, ENERGIZER_RADIUS)
  }
  addAllDots()

  const resetPellets = (): void => {
    for (const dot of pellets.values()) dot.destroy()
    pellets.clear()
    addAllDots()
  }

  const setWallsFlash = (on: boolean): void => {
    walls.tint = on ? FLASH_COLOR : WALL_COLOR
  }

  return { container, pellets, resetPellets, setWallsFlash }
}
