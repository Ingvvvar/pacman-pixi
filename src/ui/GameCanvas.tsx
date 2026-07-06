import { useEffect, useRef } from 'react'
import type { Application } from 'pixi.js'
import { createGameApp } from '../game/render/app'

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
    let app: Application | null = null

    createGameApp()
      .then((created) => {
        if (cancelled) {
          created.destroy(true, { children: true })
          return
        }
        app = created
        container.appendChild(created.canvas)
      })
      .catch((error: unknown) => {
        console.error('Failed to initialize Pixi application', error)
      })

    return () => {
      cancelled = true
      app?.destroy(true, { children: true })
      app = null
    }
  }, [])

  return <div ref={containerRef} className="game-canvas" />
}
