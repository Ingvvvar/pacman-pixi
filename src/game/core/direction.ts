// Movement directions shared by Pacman and (phase 4) ghosts. Pure logic.

export type Direction = 'up' | 'down' | 'left' | 'right'

export const DIRECTIONS: readonly Direction[] = ['up', 'down', 'left', 'right']

export interface Vec {
  dx: number
  dy: number
}

export const DIRECTION_VECTORS: Record<Direction, Readonly<Vec>> = {
  up: { dx: 0, dy: -1 },
  down: { dx: 0, dy: 1 },
  left: { dx: -1, dy: 0 },
  right: { dx: 1, dy: 0 },
}

const OPPOSITES: Record<Direction, Direction> = {
  up: 'down',
  down: 'up',
  left: 'right',
  right: 'left',
}

export function opposite(dir: Direction): Direction {
  return OPPOSITES[dir]
}
