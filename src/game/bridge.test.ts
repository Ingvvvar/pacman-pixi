import { describe, expect, it, vi } from 'vitest'
import { createEmitter } from './bridge'

interface TestEvents extends Record<string, unknown> {
  score: number
  message: string
}

describe('createEmitter', () => {
  it('delivers payloads to subscribed listeners', () => {
    const emitter = createEmitter<TestEvents>()
    const onScore = vi.fn()
    emitter.on('score', onScore)

    emitter.emit('score', 100)

    expect(onScore).toHaveBeenCalledTimes(1)
    expect(onScore).toHaveBeenCalledWith(100)
  })

  it('supports multiple listeners per event', () => {
    const emitter = createEmitter<TestEvents>()
    const first = vi.fn()
    const second = vi.fn()
    emitter.on('message', first)
    emitter.on('message', second)

    emitter.emit('message', 'hello')

    expect(first).toHaveBeenCalledWith('hello')
    expect(second).toHaveBeenCalledWith('hello')
  })

  it('stops delivering after off()', () => {
    const emitter = createEmitter<TestEvents>()
    const listener = vi.fn()
    emitter.on('score', listener)
    emitter.off('score', listener)

    emitter.emit('score', 1)

    expect(listener).not.toHaveBeenCalled()
  })

  it('stops delivering after calling the returned unsubscribe', () => {
    const emitter = createEmitter<TestEvents>()
    const listener = vi.fn()
    const unsubscribe = emitter.on('score', listener)
    unsubscribe()

    emitter.emit('score', 1)

    expect(listener).not.toHaveBeenCalled()
  })

  it('does not throw when emitting without listeners', () => {
    const emitter = createEmitter<TestEvents>()

    expect(() => emitter.emit('score', 1)).not.toThrow()
  })

  it('keeps delivering to remaining listeners when one unsubscribes mid-emit', () => {
    const emitter = createEmitter<TestEvents>()
    const calls: string[] = []
    const unsubscribe = emitter.on('message', () => {
      calls.push('first')
      unsubscribe()
    })
    emitter.on('message', () => {
      calls.push('second')
    })

    emitter.emit('message', 'hi')

    expect(calls).toEqual(['first', 'second'])
  })
})
