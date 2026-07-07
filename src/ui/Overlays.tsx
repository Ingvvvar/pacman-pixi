import { commandBridge, type GameCommand } from '../game/bridge'
import type { GameStatus } from '../game/core/gameState'
import { useGameEvent } from './useGameEvent'

function send(command: GameCommand): void {
  commandBridge.emit('command', command)
}

function MenuOverlay() {
  return (
    <div className="overlay overlay-dim">
      <h1 className="overlay-title">PACMAN</h1>
      <button className="overlay-button" onClick={() => send('start')}>
        START
      </button>
      <p className="overlay-hint">Enter — старт · стрелки / WASD — движение</p>
    </div>
  )
}

function PauseOverlay() {
  return (
    <div className="overlay overlay-dim">
      <h2 className="overlay-title">PAUSED</h2>
      <button className="overlay-button" onClick={() => send('togglePause')}>
        RESUME
      </button>
      <button className="overlay-button overlay-button-secondary" onClick={() => send('quitToMenu')}>
        QUIT TO MENU
      </button>
      <p className="overlay-hint">Esc / P — продолжить · Q — в меню (прогресс теряется)</p>
    </div>
  )
}

function GameOverOverlay({ score }: { score: number }) {
  return (
    <div className="overlay overlay-dim">
      <h2 className="overlay-title overlay-title-red">GAME OVER</h2>
      <p className="overlay-score">SCORE {score}</p>
      <button className="overlay-button" onClick={() => send('start')}>
        PLAY AGAIN
      </button>
      <p className="overlay-hint">Enter — новая игра</p>
    </div>
  )
}

/** Status-driven overlays; READY and LEVEL_COMPLETE are non-blocking plaques. */
export function Overlays({ status }: { status: GameStatus }) {
  const score = useGameEvent('scoreChanged', 0)
  switch (status) {
    case 'menu':
      return <MenuOverlay />
    case 'paused':
      return <PauseOverlay />
    case 'gameOver':
      return <GameOverOverlay score={score} />
    case 'ready':
      return <div className="plaque plaque-yellow">READY!</div>
    case 'levelComplete':
      return <div className="plaque plaque-white">LEVEL COMPLETE</div>
    default:
      return null
  }
}
