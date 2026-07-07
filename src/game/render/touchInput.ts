// Touch/swipe control for mobile. No Pixi imports: resolveSwipe is unit-tested.

import type { Direction } from '../core/direction'

export const SWIPE_THRESHOLD_PX = 24

/** Classifies a completed gesture: short = tap, else the dominant axis. */
export function resolveSwipe(dx: number, dy: number, threshold: number): Direction | 'tap' {
  if (dx * dx + dy * dy < threshold * threshold) return 'tap'
  if (Math.abs(dx) >= Math.abs(dy)) return dx > 0 ? 'right' : 'left'
  return dy > 0 ? 'down' : 'up'
}

/**
 * Attaches swipe steering + tap to an element via pointer events; returns a
 * detach function. The element also needs CSS `touch-action: none` so the
 * page never scrolls. An interrupted gesture (pointercancel / pointerleave)
 * resets the anchor — the next touch must not glue onto a stale start.
 */
export function attachTouchInput(
  element: HTMLElement,
  onDirection: (dir: Direction) => void,
  onTap: () => void,
): () => void {
  let start: { id: number; x: number; y: number } | null = null

  const onPointerDown = (event: PointerEvent): void => {
    if (event.pointerType === 'mouse') return // mouse users have the keyboard
    event.preventDefault()
    start = { id: event.pointerId, x: event.clientX, y: event.clientY }
  }

  const onPointerUp = (event: PointerEvent): void => {
    if (!start || event.pointerId !== start.id) return
    event.preventDefault()
    const gesture = resolveSwipe(event.clientX - start.x, event.clientY - start.y, SWIPE_THRESHOLD_PX)
    start = null
    if (gesture === 'tap') onTap()
    else onDirection(gesture)
  }

  const onPointerAbort = (event: PointerEvent): void => {
    if (start && event.pointerId === start.id) start = null
  }

  element.addEventListener('pointerdown', onPointerDown)
  element.addEventListener('pointerup', onPointerUp)
  element.addEventListener('pointercancel', onPointerAbort)
  element.addEventListener('pointerleave', onPointerAbort)
  return () => {
    element.removeEventListener('pointerdown', onPointerDown)
    element.removeEventListener('pointerup', onPointerUp)
    element.removeEventListener('pointercancel', onPointerAbort)
    element.removeEventListener('pointerleave', onPointerAbort)
  }
}
