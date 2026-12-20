// The audio engine: one AudioContext with a music bus and an effects bus, both through a
// master volume and a gentle compressor; the effects bus has a reverb of its own (the space a
// shot rings out in). Every sound is made in code (sounds.ts) from fresh oscillator and noise
// nodes. Without Web Audio (old browsers, tests) every call does nothing.
// Browsers only let sound start after the player's first click or key press: `unlockAudio`
// is called then.
import { SOUNDS, type Sound, type SoundId, type Voice } from './sounds'

export interface Volumes {
  /** 0–1 each. */
  master: number
  music: number
  effects: number
  muted: boolean
}

/** At most this many effects play at once; the oldest is cut short for a new one. */
const MAX_VOICES = 16
/** Volume changes glide over this long (s), so they don't click. */
const GLIDE = 0.05

interface Engine {
  ctx: AudioContext
  master: GainNode
  music: GainNode
  effects: GainNode
  noise: AudioBuffer
  /** The effects' reverb: sounds with `space` send some of themselves here. */
  reverb: ConvolverNode
  /** Saturation curves, by drive. */
  curves: Map<number, Float32Array<ArrayBuffer>>
  /** Effects playing now, oldest first, with when they end and their id. */
  playing: { id: SoundId; ends: number; stop: () => void }[]
  /** When each sound last started (ctx time). */
  lastPlayed: Map<SoundId, number>
}

let engine: Engine | null = null
/** When a sound last started (performance.now()), for soundJustPlayed. */
let lastStart = -Infinity
let volumes: Volumes = { master: 0.7, music: 0.5, effects: 0.7, muted: false }
/** A music volume that wins over the player's Music setting while set (the story's cinematics). */
let musicOverride: number | null = null
const listeners = new Set<(ctx: AudioContext, musicBus: GainNode) => void>()

const AudioContextClass: typeof AudioContext | undefined =
  typeof window !== 'undefined' ? (window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext) : undefined

/** True once sound can play (the context exists and runs). */
export const audioReady = (): boolean => engine !== null && engine.ctx.state === 'running'

/** The audio context, once the first click or key press has created it (for the recorded narration). */
export const audioContext = (): AudioContext | null => engine?.ctx ?? null

/** Called on the first click or key press (and harmless later): creates or resumes the context. */
export function unlockAudio(): void {
  if (!AudioContextClass) return
  if (!engine) {
    try {
      engine = createEngine(new AudioContextClass())
    } catch {
      return
    }
    for (const listener of listeners) listener(engine.ctx, engine.music)
  }
  if (engine.ctx.state === 'suspended' && document.visibilityState !== 'hidden') void engine.ctx.resume().catch(() => {})
}

/** Calls `listener` once the context exists (at once if it does): for the music. */
export function onAudioStart(listener: (ctx: AudioContext, musicBus: GainNode) => void): () => void {
  listeners.add(listener)
  if (engine) listener(engine.ctx, engine.music)
  return () => listeners.delete(listener)
}

function createEngine(ctx: AudioContext): Engine {
  const compressor = ctx.createDynamicsCompressor()
  compressor.threshold.value = -14
  compressor.knee.value = 12
  compressor.ratio.value = 4
  compressor.attack.value = 0.005
  compressor.release.value = 0.2
  compressor.connect(ctx.destination)
  const master = ctx.createGain()
  master.connect(compressor)
  const music = ctx.createGain()
  music.connect(master)
  const effects = ctx.createGain()
  effects.connect(master)
  // Two seconds of white noise, shared by every noise voice.
  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
  const data = noise.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  // The reverb: 1.8 s of stereo noise fading away, darker as it fades (a smoothed copy mixed
  // in more and more), after a short gap, so a shot is heard first and its echo after it.
  const reverb = ctx.createConvolver()
  const length = Math.floor(ctx.sampleRate * 1.8)
  const gap = Math.floor(ctx.sampleRate * 0.012)
  const impulse = ctx.createBuffer(2, length, ctx.sampleRate)
  for (let channel = 0; channel < 2; channel++) {
    const tail = impulse.getChannelData(channel)
    let smooth = 0
    for (let i = gap; i < length; i++) {
      const t = (i - gap) / (length - gap)
      const white = Math.random() * 2 - 1
      smooth += (white - smooth) * 0.25
      tail[i] = (white * (1 - t) + smooth * t * 2) * (1 - t) ** 3
    }
  }
  reverb.buffer = impulse
  const wet = ctx.createGain()
  wet.gain.value = 0.5
  reverb.connect(wet)
  wet.connect(effects)
  const e: Engine = { ctx, master, music, effects, noise, reverb, curves: new Map(), playing: [], lastPlayed: new Map() }
  applyVolumes(e, true)
  return e
}

function applyVolumes(e: Engine, now = false): void {
  const set = (param: AudioParam, value: number) => {
    if (now) param.value = value
    else param.setTargetAtTime(value, e.ctx.currentTime, GLIDE)
  }
  set(e.master.gain, volumes.muted ? 0 : volumes.master)
  // Squared, so the sliders feel even to the ear.
  set(e.music.gain, (musicOverride ?? volumes.music) ** 2)
  set(e.effects.gain, volumes.effects ** 2)
}

/** The volumes (from the settings). */
export function setVolumes(next: Volumes): void {
  volumes = next
  if (engine) applyVolumes(engine)
}

/** A music volume (0–1) to use instead of the Music setting, or null to follow it again. */
export function setMusicOverride(volume: number | null): void {
  if (volume === musicOverride) return
  musicOverride = volume
  if (engine) applyVolumes(engine)
}

/** Suspends the context while the page is hidden, and resumes it once shown (after it was unlocked). */
export function setPageVisible(visible: boolean): void {
  if (!engine) return
  if (visible) void engine.ctx.resume().catch(() => {})
  else void engine.ctx.suspend().catch(() => {})
}

export interface PlayOptions {
  /** −1 (left) to 1 (right). */
  pan?: number
  /** Multiplies every frequency. */
  pitch?: number
  /** Multiplies the volume. */
  volume?: number
}

/**
 * Plays a sound, unless it played less than its cooldown ago, or as many of it as it allows
 * are playing. Returns whether it played.
 */
export function playSound(id: SoundId, options: PlayOptions = {}): boolean {
  if (!engine || engine.ctx.state !== 'running' || volumes.muted) return false
  const e = engine
  const sound: Sound = SOUNDS[id]
  const now = e.ctx.currentTime
  const last = e.lastPlayed.get(id)
  if (last !== undefined && now - last < (sound.cooldown ?? 0.04)) return false
  e.playing = e.playing.filter((p) => p.ends > now)
  if (sound.maxVoices !== undefined && e.playing.filter((p) => p.id === id).length >= sound.maxVoices) return false
  while (e.playing.length >= MAX_VOICES) e.playing.shift()!.stop()
  e.lastPlayed.set(id, now)
  lastStart = performance.now()

  const out = e.ctx.createGain()
  out.gain.value = (sound.volume ?? 1) * (options.volume ?? 1)
  let tail: AudioNode = out
  if (options.pan) {
    const panner = e.ctx.createStereoPanner()
    panner.pan.value = Math.max(-1, Math.min(1, options.pan))
    out.connect(panner)
    tail = panner
  }
  tail.connect(e.effects)
  let send: GainNode | null = null
  if (sound.space) {
    send = e.ctx.createGain()
    send.gain.value = sound.space
    tail.connect(send)
    send.connect(e.reverb)
  }
  // A little random pitch, so repeated sounds don't sound mechanical.
  const pitch = (options.pitch ?? 1) * (1 + (Math.random() * 2 - 1) * (sound.jitter ?? 0.03))
  const sources: AudioScheduledSourceNode[] = []
  let ends = now
  let longest: AudioScheduledSourceNode | null = null
  for (const voice of sound.voices) {
    const end = playVoice(e, voice, now + (voice.delay ?? 0), pitch, out, sources)
    if (end >= ends) [ends, longest] = [end, sources.at(-1)!]
  }
  const stop = () => {
    for (const s of sources) {
      try {
        s.stop()
      } catch {
        // already stopped
      }
    }
  }
  longest?.addEventListener('ended', () => {
    out.disconnect()
    tail.disconnect()
    send?.disconnect()
  })
  e.playing.push({ id, ends, stop })
  return true
}

/** Schedules one voice; returns when it ends. */
function playVoice(e: Engine, voice: Voice, start: number, pitch: number, out: AudioNode, sources: AudioScheduledSourceNode[]): number {
  const { ctx } = e
  const attack = voice.attack ?? 0.005
  const decay = voice.decay
  const end = start + attack + decay
  const env = ctx.createGain()
  env.gain.setValueAtTime(0, start)
  env.gain.linearRampToValueAtTime(voice.gain ?? 1, start + attack)
  env.gain.exponentialRampToValueAtTime(0.0001, end)
  env.connect(out)

  let source: AudioScheduledSourceNode
  if (voice.wave === 'noise') {
    const noise = ctx.createBufferSource()
    noise.buffer = e.noise
    noise.loop = true
    noise.playbackRate.value = pitch
    source = noise
  } else {
    const osc = ctx.createOscillator()
    osc.type = voice.wave
    const from = (voice.freq ?? 440) * pitch
    const to = Math.max(1, (voice.to ?? voice.freq ?? 440) * pitch)
    const sweepEnd = start + (voice.sweep ?? attack + decay)
    osc.frequency.setValueAtTime(from, start)
    if (voice.to !== undefined) osc.frequency.exponentialRampToValueAtTime(to, sweepEnd)
    if (voice.detune) osc.detune.value = voice.detune
    if (voice.fm) {
      // The modulator follows the voice's sweep, so the timbre stays the same as the pitch falls.
      const { ratio, depth, to: depthTo = depth } = voice.fm
      const mod = ctx.createOscillator()
      mod.frequency.setValueAtTime(from * ratio, start)
      if (voice.to !== undefined) mod.frequency.exponentialRampToValueAtTime(to * ratio, sweepEnd)
      const amount = ctx.createGain()
      amount.gain.setValueAtTime(from * depth, start)
      amount.gain.linearRampToValueAtTime(to * depthTo, end)
      mod.connect(amount)
      amount.connect(osc.frequency)
      mod.start(start)
      mod.stop(end + 0.02)
      sources.push(mod)
    }
    source = osc
  }
  let head: AudioNode = source
  if (voice.drive) {
    const shaper = ctx.createWaveShaper()
    shaper.curve = curveFor(e, voice.drive)
    shaper.oversample = '2x'
    head.connect(shaper)
    head = shaper
  }
  if (voice.filter) {
    const filter = ctx.createBiquadFilter()
    filter.type = voice.filter.type
    filter.frequency.setValueAtTime(voice.filter.freq * pitch, start)
    if (voice.filter.to !== undefined) filter.frequency.exponentialRampToValueAtTime(Math.max(1, voice.filter.to * pitch), end)
    filter.Q.value = voice.filter.q ?? 1
    head.connect(filter)
    head = filter
  }
  head.connect(env)
  source.start(start)
  source.stop(end + 0.02)
  sources.push(source)
  return end
}

/** A saturation curve (tanh, scaled so full input stays full), made once per drive. */
function curveFor(e: Engine, drive: number): Float32Array<ArrayBuffer> {
  let curve = e.curves.get(drive)
  if (!curve) {
    curve = new Float32Array(1024)
    for (let i = 0; i < curve.length; i++) curve[i] = Math.tanh(drive * ((i / (curve.length - 1)) * 2 - 1)) / Math.tanh(drive)
    e.curves.set(drive, curve)
  }
  return curve
}

/** True if a sound started in the last few milliseconds (so a button's click can give way to it). */
export const soundJustPlayed = (): boolean => performance.now() - lastStart < 30

/** For tests: forget the context. */
export function resetAudioForTests(): void {
  engine = null
  listeners.clear()
}
