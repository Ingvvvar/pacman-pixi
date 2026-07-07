import { STARTING_LIVES } from '../game/core/constants'
import { useGameEvent } from './useGameEvent'

/** Minimal HUD: score, level, lives. Subscribes to rare bridge events only. */
export function Hud() {
  const score = useGameEvent('scoreChanged', 0)
  const lives = useGameEvent('livesChanged', STARTING_LIVES)
  const level = useGameEvent('levelChanged', 1)

  return (
    <div className="hud">
      <span className="hud-score">SCORE {score}</span>
      <span className="hud-level">LEVEL {level}</span>
      <span className="hud-lives" aria-label={`lives: ${lives}`}>
        {'♥'.repeat(Math.max(lives, 0))}
      </span>
    </div>
  )
}
