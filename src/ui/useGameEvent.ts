import { useEffect, useState } from 'react'
import { gameBridge, type GameEvents } from '../game/bridge'

/** Subscribes to one bridge event and mirrors its latest payload as state. */
export function useGameEvent<K extends keyof GameEvents>(event: K, initial: GameEvents[K]): GameEvents[K] {
  const [value, setValue] = useState<GameEvents[K]>(initial)
  useEffect(() => gameBridge.on(event, setValue), [event])
  return value
}
