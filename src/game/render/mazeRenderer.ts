import { Container, Graphics } from 'pixi.js'
import { TILE_SIZE } from '../core/constants'
import { TILE, type Maze, type TilePos } from '../core/maze'

// Classic palette; glow and line-traced walls arrive with phase 6 (polish).
const WALL_COLOR = 0x2121de
const DOOR_COLOR = 0xffb8de
const PELLET_COLOR = 0xffb8ae
const PELLET_RADIUS = 1
const ENERGIZER_RADIUS = 3
const DOOR_HEIGHT = 2

export interface MazeLayer {
  container: Container
  /** Pellet/energizer graphics by "col,row" key; phase 3 removes them when eaten. */
  pellets: Map<string, Graphics>
}

export function tileKey(pos: TilePos): string {
  return `${pos.col},${pos.row}`
}

export function createMazeLayer(maze: Maze): MazeLayer {
  const container = new Container()

  // All walls in a SINGLE Graphics: adjacent rects merge into one geometry, so a
  // fractional letterbox scale cannot open hairline seams between tiles, and the
  // display list stays cheap. Same object also batches the house door rect.
  const walls = new Graphics()
  for (let row = 0; row < maze.rows; row++) {
    for (let col = 0; col < maze.cols; col++) {
      if (maze.tiles[row][col] === TILE.WALL) {
        walls.rect(col * TILE_SIZE, row * TILE_SIZE, TILE_SIZE, TILE_SIZE)
      }
    }
  }
  walls.fill(WALL_COLOR)
  for (let row = 0; row < maze.rows; row++) {
    for (let col = 0; col < maze.cols; col++) {
      if (maze.tiles[row][col] === TILE.DOOR) {
        // Thin horizontal bar, vertically centered in the tile.
        walls.rect(
          col * TILE_SIZE,
          row * TILE_SIZE + (TILE_SIZE - DOOR_HEIGHT) / 2,
          TILE_SIZE,
          DOOR_HEIGHT,
        )
      }
    }
  }
  walls.fill(DOOR_COLOR)
  container.addChild(walls)

  // Pellets and energizers are individual objects: phase 3 removes them one by one.
  const pellets = new Map<string, Graphics>()
  const addDot = (pos: TilePos, radius: number): void => {
    const dot = new Graphics().circle(0, 0, radius).fill(PELLET_COLOR)
    dot.position.set((pos.col + 0.5) * TILE_SIZE, (pos.row + 0.5) * TILE_SIZE)
    container.addChild(dot)
    pellets.set(tileKey(pos), dot)
  }
  for (const pos of maze.pellets) addDot(pos, PELLET_RADIUS)
  for (const pos of maze.energizers) addDot(pos, ENERGIZER_RADIUS)

  return { container, pellets }
}
