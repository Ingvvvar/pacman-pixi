// Maze model: classic 28x31 layout, parsing and walkability helpers.
// Pure logic — no Pixi/DOM imports here.

import { GRID_COLS, GRID_ROWS } from './constants'

/** One maze tile. Values match the characters used in MAZE_LAYOUT. */
export const TILE = {
  WALL: '#',
  PELLET: '.',
  ENERGIZER: 'o',
  /** Walkable path without a pellet (tunnel, house ring, spawn cells). */
  PATH: ' ',
  /** Non-walkable emptiness outside the maze (pockets flanking the tunnel). */
  VOID: '_',
  /** Ghost house door: walkable for ghosts only (phase 4). */
  DOOR: '-',
  /** Ghost house interior: walkable for ghosts only (phase 4). */
  HOUSE: 'h',
} as const

export type Tile = (typeof TILE)[keyof typeof TILE]

const VALID_TILES: ReadonlySet<string> = new Set(Object.values(TILE))

export interface TilePos {
  col: number
  row: number
}

/** Canonical string key for a tile, used by pellet bookkeeping and the renderer. */
export function tileKey(pos: TilePos): string {
  return `${pos.col},${pos.row}`
}

export interface Maze {
  cols: number
  rows: number
  /** Indexed as tiles[row][col]. */
  tiles: Tile[][]
  pellets: TilePos[]
  energizers: TilePos[]
  /** Rows whose edge columns are walkable, i.e. tunnel rows. */
  tunnelRows: number[]
}

/**
 * Classic layout, 28x31. See TILE for the character legend.
 * Note: ' ' (walkable path) and '_' (void) are distinct on purpose —
 * classic ASCII maps use one character for both, which breaks reachability.
 */
export const MAZE_LAYOUT: readonly string[] = [
  '############################',
  '#............##............#',
  '#.####.#####.##.#####.####.#',
  '#o####.#####.##.#####.####o#',
  '#.####.#####.##.#####.####.#',
  '#..........................#',
  '#.####.##.########.##.####.#',
  '#.####.##.########.##.####.#',
  '#......##....##....##......#',
  '######.##### ## #####.######',
  '_____#.##### ## #####.#_____',
  '_____#.##          ##.#_____',
  '_____#.## ###--### ##.#_____',
  '######.## #hhhhhh# ##.######',
  '      .   #hhhhhh#   .      ',
  '######.## #hhhhhh# ##.######',
  '_____#.## ######## ##.#_____',
  '_____#.##          ##.#_____',
  '_____#.## ######## ##.#_____',
  '######.## ######## ##.######',
  '#............##............#',
  '#.####.#####.##.#####.####.#',
  '#.####.#####.##.#####.####.#',
  '#o..##.......  .......##..o#',
  '###.##.##.########.##.##.###',
  '###.##.##.########.##.##.###',
  '#......##....##....##......#',
  '#.##########.##.##########.#',
  '#.##########.##.##########.#',
  '#..........................#',
  '############################',
]

export function isWalkableForPacman(tile: Tile): boolean {
  return tile === TILE.PELLET || tile === TILE.ENERGIZER || tile === TILE.PATH
}

/** Wraps a column index through the tunnel (left edge <-> right edge). */
export function wrapCol(col: number, cols: number = GRID_COLS): number {
  return ((col % cols) + cols) % cols
}

export function parseMaze(layout: readonly string[] = MAZE_LAYOUT): Maze {
  if (layout.length !== GRID_ROWS) {
    throw new Error(`Maze must have ${GRID_ROWS} rows, got ${layout.length}`)
  }

  const tiles: Tile[][] = []
  const pellets: TilePos[] = []
  const energizers: TilePos[] = []
  const tunnelRows: number[] = []

  layout.forEach((line, row) => {
    if (line.length !== GRID_COLS) {
      throw new Error(`Maze row ${row} must have ${GRID_COLS} columns, got ${line.length}`)
    }
    const tileRow: Tile[] = []
    for (let col = 0; col < line.length; col++) {
      const char = line[col]
      if (!VALID_TILES.has(char)) {
        throw new Error(`Unknown maze character "${char}" at col ${col}, row ${row}`)
      }
      const tile = char as Tile
      tileRow.push(tile)
      if (tile === TILE.PELLET) pellets.push({ col, row })
      if (tile === TILE.ENERGIZER) energizers.push({ col, row })
    }
    tiles.push(tileRow)
    if (isWalkableForPacman(tileRow[0]) || isWalkableForPacman(tileRow[GRID_COLS - 1])) {
      tunnelRows.push(row)
    }
  })

  return { cols: GRID_COLS, rows: GRID_ROWS, tiles, pellets, energizers, tunnelRows }
}

/** Tile lookup with tunnel wrap on columns. Row must be in bounds. */
export function tileAt(maze: Maze, col: number, row: number): Tile {
  if (row < 0 || row >= maze.rows) {
    throw new Error(`Row ${row} is out of bounds`)
  }
  return maze.tiles[row][wrapCol(col, maze.cols)]
}
