import type { Direction } from '../core/direction'

// WASD by physical key position (layout-independent, works on ЙЦУКЕН too);
// arrows by logical key.
const DIRECTION_BY_CODE: Readonly<Record<string, Direction>> = {
  KeyW: 'up',
  KeyA: 'left',
  KeyS: 'down',
  KeyD: 'right',
}

const DIRECTION_BY_KEY: Readonly<Record<string, Direction>> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
}

/** Attaches arrows + WASD control to the window; returns a detach function. */
export function attachKeyboardInput(onDirection: (dir: Direction) => void): () => void {
  const onKeyDown = (event: KeyboardEvent): void => {
    const dir = DIRECTION_BY_CODE[event.code] ?? DIRECTION_BY_KEY[event.key]
    if (!dir) return
    event.preventDefault() // arrows would scroll the page
    onDirection(dir)
  }
  window.addEventListener('keydown', onKeyDown)
  return () => window.removeEventListener('keydown', onKeyDown)
}
