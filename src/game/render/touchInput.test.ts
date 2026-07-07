import { describe, expect, it } from 'vitest'
import { resolveSwipe, SWIPE_THRESHOLD_PX } from './touchInput'

describe('resolveSwipe', () => {
  it('returns tap for movement under the threshold', () => {
    expect(resolveSwipe(0, 0, 24)).toBe('tap')
    expect(resolveSwipe(10, -10, 24)).toBe('tap')
    expect(resolveSwipe(23.9, 0, 24)).toBe('tap')
  })

  it('maps the dominant axis to a direction at/over the threshold', () => {
    expect(resolveSwipe(30, 5, 24)).toBe('right')
    expect(resolveSwipe(-30, 5, 24)).toBe('left')
    expect(resolveSwipe(5, 30, 24)).toBe('down')
    expect(resolveSwipe(5, -30, 24)).toBe('up')
  })

  it('uses euclidean distance for the threshold, axis dominance for direction', () => {
    // 20/20: distance ~28.3 >= 24, |dx| === |dy| -> horizontal wins the tie.
    expect(resolveSwipe(20, 20, 24)).toBe('right')
    expect(resolveSwipe(-18, 20, 24)).toBe('down') // diagonal, vertical dominant
  })

  it('exports a sane default threshold', () => {
    expect(SWIPE_THRESHOLD_PX).toBeGreaterThan(0)
  })
})
