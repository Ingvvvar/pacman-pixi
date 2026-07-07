// Synthesized SFX via Web Audio — no audio assets. The AudioContext is
// created/resumed ONLY from a user gesture (unlock() on the start command).
//
// Every voice is built from short-lived nodes with a scheduled stop() and a
// guaranteed disconnect() of the whole subgraph on 'ended' — waka fires
// thousands of oscillators per run and the graph must not grow. A simple
// voice-count limiter keeps floods (energizer + ghost chain) from stacking
// into mush.

export type SfxName = 'waka' | 'energizer' | 'ghostEaten' | 'death' | 'start' | 'fruit'

const MASTER_GAIN = 0.18
const MAX_VOICES = 8
const MUTE_STORAGE_KEY = 'pacman-muted'

export function isMutedInitially(): boolean {
  try {
    return localStorage.getItem(MUTE_STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

export interface AudioEngine {
  /** Call from a user-gesture handler; creates/resumes the context. */
  unlock(): void
  setMuted(muted: boolean): void
  isMuted(): boolean
  play(sfx: SfxName): void
  destroy(): void
}

interface Voice {
  /** Oscillators to start; the LAST one must be the longest (drives cleanup). */
  sources: OscillatorNode[]
  stopAt: number
}

export function createAudioEngine(): AudioEngine {
  let ctx: AudioContext | null = null
  let master: GainNode | null = null
  let muted = isMutedInitially()
  let wakaFlip = false
  let activeVoices = 0

  const unlock = (): void => {
    if (!ctx) {
      ctx = new AudioContext()
      master = ctx.createGain()
      master.gain.value = muted ? 0 : MASTER_GAIN
      master.connect(ctx.destination)
    }
    if (ctx.state === 'suspended') void ctx.resume()
  }

  const setMuted = (value: boolean): void => {
    muted = value
    try {
      localStorage.setItem(MUTE_STORAGE_KEY, value ? '1' : '0')
    } catch {
      // storage unavailable: mute still applies for this session
    }
    if (master && ctx) master.gain.setValueAtTime(value ? 0 : MASTER_GAIN, ctx.currentTime)
  }

  /**
   * Runs one voice: an envelope gain into master, sources started now and
   * stopped at voice.stopAt; on the longest source's 'ended' the ENTIRE
   * subgraph is disconnected and the voice slot is released.
   */
  const spawnVoice = (build: (ctx: AudioContext, out: GainNode) => Voice): void => {
    if (!ctx || !master || ctx.state !== 'running' || muted) return
    if (activeVoices >= MAX_VOICES) return // limiter: drop extras in floods
    activeVoices++
    const out = ctx.createGain()
    out.connect(master)
    const { sources, stopAt } = build(ctx, out)
    for (const source of sources) {
      source.start()
      source.stop(stopAt)
    }
    sources[sources.length - 1].onended = () => {
      for (const source of sources) source.disconnect()
      out.disconnect()
      activeVoices--
    }
  }

  const osc = (context: AudioContext, type: OscillatorType, freq: number): OscillatorNode => {
    const node = context.createOscillator()
    node.type = type
    node.frequency.value = freq
    return node
  }

  const play = (sfx: SfxName): void => {
    switch (sfx) {
      case 'waka':
        // Classic chomp: two alternating short blips.
        wakaFlip = !wakaFlip
        spawnVoice((context, out) => {
          const t = context.currentTime
          const o = osc(context, 'triangle', wakaFlip ? 310 : 220)
          o.frequency.exponentialRampToValueAtTime(wakaFlip ? 220 : 310, t + 0.06)
          o.connect(out)
          out.gain.setValueAtTime(0.5, t)
          out.gain.exponentialRampToValueAtTime(0.001, t + 0.07)
          return { sources: [o], stopAt: t + 0.08 }
        })
        break
      case 'energizer':
        spawnVoice((context, out) => {
          const t = context.currentTime
          const o = osc(context, 'sawtooth', 160)
          o.frequency.exponentialRampToValueAtTime(640, t + 0.28)
          o.connect(out)
          out.gain.setValueAtTime(0.35, t)
          out.gain.exponentialRampToValueAtTime(0.001, t + 0.32)
          return { sources: [o], stopAt: t + 0.34 }
        })
        break
      case 'ghostEaten':
        spawnVoice((context, out) => {
          const t = context.currentTime
          const o = osc(context, 'square', 420)
          o.frequency.setValueAtTime(420, t)
          o.frequency.setValueAtTime(680, t + 0.06)
          o.frequency.setValueAtTime(1050, t + 0.12)
          o.connect(out)
          out.gain.setValueAtTime(0.3, t)
          out.gain.exponentialRampToValueAtTime(0.001, t + 0.2)
          return { sources: [o], stopAt: t + 0.22 }
        })
        break
      case 'death':
        spawnVoice((context, out) => {
          const t = context.currentTime
          const o = osc(context, 'sawtooth', 480)
          o.frequency.exponentialRampToValueAtTime(55, t + 0.75)
          const wobble = osc(context, 'sine', 9)
          const wobbleGain = context.createGain()
          wobbleGain.gain.value = 30
          wobble.connect(wobbleGain)
          wobbleGain.connect(o.frequency)
          o.connect(out)
          out.gain.setValueAtTime(0.4, t)
          out.gain.exponentialRampToValueAtTime(0.001, t + 0.8)
          // The main osc is last: it drives the cleanup of both.
          return { sources: [wobble, o], stopAt: t + 0.82 }
        })
        break
      case 'start':
        spawnVoice((context, out) => {
          const t = context.currentTime
          const notes = [523, 659, 784, 1047] // C5 E5 G5 C6
          const o = osc(context, 'triangle', notes[0])
          notes.forEach((freq, i) => o.frequency.setValueAtTime(freq, t + i * 0.12))
          o.connect(out)
          out.gain.setValueAtTime(0.4, t)
          out.gain.setValueAtTime(0.4, t + 0.36)
          out.gain.exponentialRampToValueAtTime(0.001, t + 0.55)
          return { sources: [o], stopAt: t + 0.57 }
        })
        break
      case 'fruit':
        spawnVoice((context, out) => {
          const t = context.currentTime
          const o = osc(context, 'square', 700)
          o.frequency.setValueAtTime(700, t)
          o.frequency.setValueAtTime(1000, t + 0.08)
          o.connect(out)
          out.gain.setValueAtTime(0.3, t)
          out.gain.exponentialRampToValueAtTime(0.001, t + 0.16)
          return { sources: [o], stopAt: t + 0.18 }
        })
        break
    }
  }

  const destroy = (): void => {
    if (ctx) void ctx.close()
    ctx = null
    master = null
  }

  return { unlock, setMuted, isMuted: () => muted, play, destroy }
}
