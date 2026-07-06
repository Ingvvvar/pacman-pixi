import { describe, expect, it } from 'vitest'
import {
  ENERGIZER_COUNT,
  GRID_COLS,
  GRID_ROWS,
  PACMAN_SPAWN_TILE,
  PELLET_COUNT,
} from './constants'
import {
  MAZE_LAYOUT,
  TILE,
  isWalkableForPacman,
  parseMaze,
  wrapCol,
  type Maze,
  type TilePos,
} from './maze'

const maze = parseMaze(MAZE_LAYOUT)

const key = (col: number, row: number): string => `${col},${row}`

/** BFS over Pacman-walkable tiles with tunnel wrap on columns. */
function reachableFrom(m: Maze, start: TilePos): Set<string> {
  expect(isWalkableForPacman(m.tiles[start.row][start.col]), 'start tile must be walkable').toBe(
    true,
  )
  const visited = new Set<string>([key(start.col, start.row)])
  const queue: TilePos[] = [start]
  for (let head = 0; head < queue.length; head++) {
    const { col, row } = queue[head]
    for (const [dc, dr] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const nRow = row + dr
      if (nRow < 0 || nRow >= m.rows) continue
      const nCol = wrapCol(col + dc, m.cols)
      if (visited.has(key(nCol, nRow))) continue
      if (!isWalkableForPacman(m.tiles[nRow][nCol])) continue
      visited.add(key(nCol, nRow))
      queue.push({ col: nCol, row: nRow })
    }
  }
  return visited
}

describe('maze shape', () => {
  it('is exactly 28x31', () => {
    expect(MAZE_LAYOUT).toHaveLength(GRID_ROWS)
    for (const row of MAZE_LAYOUT) {
      expect(row).toHaveLength(GRID_COLS)
    }
  })

  it('rejects malformed layouts', () => {
    expect(() => parseMaze(['###'])).toThrow(/rows/)
    expect(() => parseMaze(Array<string>(GRID_ROWS).fill('#'.repeat(GRID_COLS - 1)))).toThrow(
      /columns/,
    )
    const withUnknown = [...MAZE_LAYOUT]
    withUnknown[1] = withUnknown[1].replace('.', 'X')
    expect(() => parseMaze(withUnknown)).toThrow(/Unknown maze character/)
  })

  it('Pacman spawn tiles are walkable empty path', () => {
    expect(maze.tiles[PACMAN_SPAWN_TILE.row][PACMAN_SPAWN_TILE.col]).toBe(TILE.PATH)
    expect(maze.tiles[PACMAN_SPAWN_TILE.row][PACMAN_SPAWN_TILE.col + 1]).toBe(TILE.PATH)
  })
})

describe('mirror symmetry', () => {
  it('is strictly mirror-symmetric around the vertical axis', () => {
    for (let row = 0; row < GRID_ROWS; row++) {
      for (let col = 0; col < GRID_COLS; col++) {
        expect(maze.tiles[row][col], `tile (${col},${row})`).toBe(
          maze.tiles[row][GRID_COLS - 1 - col],
        )
      }
    }
  })

  it('is walkability-symmetric (required even where characters may differ)', () => {
    for (let row = 0; row < GRID_ROWS; row++) {
      for (let col = 0; col < GRID_COLS; col++) {
        expect(isWalkableForPacman(maze.tiles[row][col]), `tile (${col},${row})`).toBe(
          isWalkableForPacman(maze.tiles[row][GRID_COLS - 1 - col]),
        )
      }
    }
  })
})

describe('pellets and energizers', () => {
  it(`has exactly ${PELLET_COUNT} pellets`, () => {
    expect(maze.pellets).toHaveLength(PELLET_COUNT)
  })

  it(`has exactly ${ENERGIZER_COUNT} energizers at the classic corner positions`, () => {
    expect(maze.energizers).toHaveLength(ENERGIZER_COUNT)
    const positions = new Set(maze.energizers.map((p) => key(p.col, p.row)))
    expect(positions).toEqual(new Set(['1,3', '26,3', '1,23', '26,23']))
  })
})

describe('reachability (flood fill from Pacman spawn)', () => {
  const visited = reachableFrom(maze, PACMAN_SPAWN_TILE)

  it('reaches every pellet', () => {
    for (const p of maze.pellets) {
      expect(visited.has(key(p.col, p.row)), `pellet (${p.col},${p.row})`).toBe(true)
    }
  })

  it('reaches every energizer', () => {
    for (const p of maze.energizers) {
      expect(visited.has(key(p.col, p.row)), `energizer (${p.col},${p.row})`).toBe(true)
    }
  })

  it('reaches both tunnel mouths', () => {
    expect(visited.has(key(0, 14))).toBe(true)
    expect(visited.has(key(GRID_COLS - 1, 14))).toBe(true)
  })

  it('cannot enter the ghost house (door blocks Pacman) or the void', () => {
    for (let row = 0; row < GRID_ROWS; row++) {
      for (let col = 0; col < GRID_COLS; col++) {
        const tile = maze.tiles[row][col]
        if (tile === TILE.HOUSE || tile === TILE.DOOR || tile === TILE.VOID) {
          expect(visited.has(key(col, row)), `tile (${col},${row})`).toBe(false)
        }
      }
    }
  })

  it('wraps columns through the tunnel', () => {
    expect(wrapCol(-1)).toBe(GRID_COLS - 1)
    expect(wrapCol(GRID_COLS)).toBe(0)
    expect(wrapCol(5)).toBe(5)
  })
})

describe('perimeter integrity', () => {
  it('has solid walls on the top and bottom rows', () => {
    for (let col = 0; col < GRID_COLS; col++) {
      expect(maze.tiles[0][col], `top (${col},0)`).toBe(TILE.WALL)
      expect(maze.tiles[GRID_ROWS - 1][col], `bottom (${col},${GRID_ROWS - 1})`).toBe(TILE.WALL)
    }
  })

  it('has walls or void on edge columns except two tunnel openings on one row', () => {
    const openings: string[] = []
    for (let row = 0; row < GRID_ROWS; row++) {
      for (const col of [0, GRID_COLS - 1]) {
        const tile = maze.tiles[row][col]
        if (tile !== TILE.WALL && tile !== TILE.VOID) {
          expect(isWalkableForPacman(tile), `edge (${col},${row}) must be walkable`).toBe(true)
          openings.push(key(col, row))
        }
      }
    }
    expect(openings).toEqual([key(0, 14), key(GRID_COLS - 1, 14)])
    expect(maze.tunnelRows).toEqual([14])
  })
})
