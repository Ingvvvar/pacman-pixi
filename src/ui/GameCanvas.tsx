import { useEffect, useRef } from 'react'
import { createGameApp, type GameApp } from '../game/render/app'

/**
 * Mounts the Pixi Application into a plain div, outside React's render cycle.
 * Game state never flows through React; see src/game/bridge.ts for events.
 */
export function GameCanvas() {
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    // Unmount (incl. StrictMode's dev remount) can happen before async init resolves.
    let cancelled = false
    let game: GameApp | null = null

    createGameApp()
      .then((created) => {
        if (cancelled) {
          created.destroy()
          return
        }
        game = created
        container.appendChild(created.app.canvas)
      })
      .catch((error: unknown) => {
        console.error('Failed to initialize Pixi application', error)
      })

    return () => {
      cancelled = true
      game?.destroy()
      game = null
    }
  }, [])

  return <div ref={containerRef} className="game-canvas" />
}
