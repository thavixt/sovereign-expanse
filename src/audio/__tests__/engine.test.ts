import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SOUNDS, type Sound } from '../sounds'

/** Just enough of Web Audio for the engine: nodes that accept every call and do nothing. */
class FakeParam {
  value = 0
  setValueAtTime = () => this
  linearRampToValueAtTime = () => this
  exponentialRampToValueAtTime = () => this
  setTargetAtTime = () => this
  cancelScheduledValues = () => this
}
class FakeNode {
  gain = new FakeParam()
  frequency = new FakeParam()
  detune = new FakeParam()
  Q = new FakeParam()
  pan = new FakeParam()
  playbackRate = new FakeParam()
  threshold = new FakeParam()
  knee = new FakeParam()
  ratio = new FakeParam()
  attack = new FakeParam()
  release = new FakeParam()
  type = ''
  buffer: unknown = null
  loop = false
  connect = () => this
  disconnect = () => {}
  start = () => {}
  stop = () => {}
  addEventListener = () => {}
}
class FakeContext {
  /** Every context made, newest last. */
  static made: FakeContext[] = []
  currentTime = 0
  state = 'running'
  sampleRate = 8000
  destination = new FakeNode()
  constructor() {
    FakeContext.made.push(this)
  }
  createGain = () => new FakeNode()
  createOscillator = () => new FakeNode()
  createBufferSource = () => new FakeNode()
  createBiquadFilter = () => new FakeNode()
  createStereoPanner = () => new FakeNode()
  createDynamicsCompressor = () => new FakeNode()
  createConvolver = () => new FakeNode()
  createWaveShaper = () => new FakeNode()
  createBuffer = (_channels: number, length: number) => ({ getChannelData: () => new Float32Array(length) })
  resume = () => Promise.resolve()
  suspend = () => Promise.resolve()
}

let engine: typeof import('../engine')
const ctx = () => FakeContext.made.at(-1)!

beforeEach(async () => {
  vi.resetModules()
  vi.stubGlobal('window', { AudioContext: FakeContext })
  vi.stubGlobal('document', { visibilityState: 'visible' })
  engine = await import('../engine')
  engine.unlockAudio()
})
afterEach(() => vi.unstubAllGlobals())

describe('the audio engine', () => {
  it('starts on the first gesture, once', () => {
    expect(engine.audioReady()).toBe(true)
    const count = FakeContext.made.length
    engine.unlockAudio()
    expect(FakeContext.made.length).toBe(count)
  })

  it('waits out a sound’s cooldown', () => {
    expect(engine.playSound('alert')).toBe(true)
    expect(engine.playSound('alert')).toBe(false)
    ctx().currentTime = 2
    expect(engine.playSound('alert')).toBe(true)
  })

  it('plays only so many of one sound at once', () => {
    // laserHeavy allows 3 at once: a fourth, just past the cooldown, waits until the first is over.
    const sound: Sound = SOUNDS.laserHeavy
    const gap = sound.cooldown! + 0.001
    const length = Math.max(...sound.voices.map((v) => (v.delay ?? 0) + (v.attack ?? 0.005) + v.decay))
    expect(gap * 3).toBeLessThan(length)
    const played = Array.from({ length: 4 }, (_, i) => {
      ctx().currentTime = i * gap
      return engine.playSound('laserHeavy')
    })
    expect(played).toEqual([true, true, true, false])
    ctx().currentTime = length + 0.01
    expect(engine.playSound('laserHeavy')).toBe(true)
  })

  it('is silent when muted', () => {
    engine.setVolumes({ master: 1, music: 1, effects: 1, muted: true })
    expect(engine.playSound('click')).toBe(false)
    engine.setVolumes({ master: 1, music: 1, effects: 1, muted: false })
    expect(engine.playSound('click')).toBe(true)
  })
})

describe('battle sounds', () => {
  it('play each shot and wreck once, and the end', async () => {
    const play = vi.spyOn(engine, 'playSound')
    const { battleSounds } = await import('../battleSounds')
    const sounds = battleSounds()
    const shot = { x1: 0, x2: 900, size: 12 }
    const shots = [shot, { x1: 1200, x2: 100, size: 28 }, { x1: 600, x2: 700, kind: 'tank' as const }, { x1: 500, x2: 600, kind: 'militia' as const }, { x1: 400, x2: 500, kind: 'battery' as const }]
    sounds.update({ shots, destroyed: [], ended: null })
    sounds.update({ shots, destroyed: [{ x: 10, size: 28 }], ended: null })
    sounds.update({ shots: [], destroyed: [{ x: 10, size: 28 }], ended: 'victory' })
    sounds.update({ shots: [], destroyed: [{ x: 10, size: 28 }], ended: 'victory' })
    expect(play.mock.calls.map(([id]) => id)).toEqual(['laserLight', 'hitLight', 'laserHeavy', 'hitHeavy', 'groundLaser', 'groundImpact', 'groundBlaster', 'laserHeavy', 'hitHeavy', 'explosionBig', 'victory'])
    // Panned by where it happened: shots at the shooter, hits at the target.
    expect(play.mock.calls[0][1]?.pan).toBeLessThan(0)
    expect(play.mock.calls[1][1]?.pan).toBeGreaterThan(0)
    expect(play.mock.calls[2][1]?.pan).toBeGreaterThan(0)
    expect(play.mock.calls[3][1]?.pan).toBeLessThan(0)
  })
})
