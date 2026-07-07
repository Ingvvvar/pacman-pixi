import { commandBridge } from '../game/bridge'
import { STARTING_LIVES } from '../game/core/constants'
import { isMutedInitially } from '../game/render/audio'
import { useGameEvent } from './useGameEvent'

/** Minimal HUD: score, level, lives, mute. Subscribes to rare bridge events only. */
export function Hud() {
  const score = useGameEvent('scoreChanged', 0)
  const lives = useGameEvent('livesChanged', STARTING_LIVES)
  const level = useGameEvent('levelChanged', 1)
  const muted = useGameEvent('muteChanged', isMutedInitially())

  return (
    <div className="hud">
      <span className="hud-score">SCORE {score}</span>
      <span className="hud-level">LEVEL {level}</span>
      <span className="hud-right">
        <span className="hud-lives" aria-label={`lives: ${lives}`}>
          {'♥'.repeat(Math.max(lives, 0))}
        </span>
        <button
          className="hud-mute"
          aria-label={muted ? 'unmute (M)' : 'mute (M)'}
          onClick={() => commandBridge.emit('command', 'toggleMute')}
        >
          {muted ? '🔇' : '🔊'}
        </button>
      </span>
    </div>
  )
}
