import { useEffect, useState } from 'react'
import { gameBridge } from '../game/bridge'
import { STARTING_LIVES } from '../game/core/constants'

/** Minimal HUD: score + lives. Subscribes to rare bridge events only. */
export function Hud() {
  const [score, setScore] = useState(0)
  const [lives, setLives] = useState(STARTING_LIVES)

  useEffect(() => {
    const offScore = gameBridge.on('scoreChanged', setScore)
    const offLives = gameBridge.on('livesChanged', setLives)
    return () => {
      offScore()
      offLives()
    }
  }, [])

  return (
    <div className="hud">
      <span className="hud-score">SCORE {score}</span>
      <span className="hud-lives" aria-label={`lives: ${lives}`}>
        {'♥'.repeat(lives)}
      </span>
    </div>
  )
}
