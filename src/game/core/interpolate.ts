// Render interpolation helpers. Pure math — kept in core so it is unit-tested.

export function lerp(prev: number, curr: number, alpha: number): number {
  return prev + (curr - prev) * alpha
}

/**
 * Lerp on a wrapping axis (the tunnel): interpolates along the SHORTEST path,
 * so a teleport across the edge does not sweep the sprite through the whole map.
 * Result is normalized into [0, span).
 */
export function lerpWrapped(prev: number, curr: number, alpha: number, span: number): number {
  let delta = curr - prev
  if (delta > span / 2) delta -= span
  else if (delta < -span / 2) delta += span
  const result = prev + delta * alpha
  return ((result % span) + span) % span
}
