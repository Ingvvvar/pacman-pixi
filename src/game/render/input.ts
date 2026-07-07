import type { GameCommand } from '../bridge'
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

const COMMAND_BY_CODE: Readonly<Record<string, GameCommand>> = {
  KeyP: 'togglePause',
  KeyQ: 'quitToMenu',
  KeyM: 'toggleMute',
}

const COMMAND_BY_KEY: Readonly<Record<string, GameCommand>> = {
  Enter: 'start',
  Escape: 'togglePause',
}

/**
 * Attaches arrows + WASD steering and the command keys (Enter/Esc/P/Q) to the
 * window; returns a detach function. Command validity is checked by core —
 * e.g. Enter outside menu/gameOver is simply ignored.
 */
export function attachKeyboardInput(
  onDirection: (dir: Direction) => void,
  onCommand: (command: GameCommand) => void,
): () => void {
  const onKeyDown = (event: KeyboardEvent): void => {
    const dir = DIRECTION_BY_CODE[event.code] ?? DIRECTION_BY_KEY[event.key]
    if (dir) {
      event.preventDefault() // arrows would scroll the page
      onDirection(dir)
      return
    }
    const command = COMMAND_BY_CODE[event.code] ?? COMMAND_BY_KEY[event.key]
    if (command) {
      event.preventDefault()
      onCommand(command)
    }
  }
  window.addEventListener('keydown', onKeyDown)
  return () => window.removeEventListener('keydown', onKeyDown)
}
