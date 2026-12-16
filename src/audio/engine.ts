// The audio engine: one AudioContext with a music bus and an effects bus, both through a
// master volume and a gentle compressor. Every sound is made in code (sounds.ts) from fresh
// oscillator and noise nodes. Without Web Audio (old browsers, tests) every call does nothing.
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
const MAX_VOICES = 12
/** Volume changes glide over this long (s), so they don't click. */
const GLIDE = 0.05

interface Engine {
  ctx: AudioContext
  master: GainNode
  music: GainNode
  effects: GainNode
  noise: AudioBuffer
  /** Effects playing now, oldest first, with when they end and their id. */
  playing: { id: SoundId; ends: number; stop: () => void }[]
  /** When each sound last started (ctx time). */
  lastPlayed: Map<SoundId, number>
}

let engine: Engine | null = null
/** When a sound last started (performance.now()), for soundJustPlayed. */
let lastStart = -Infinity
let volumes: Volumes = { master: 0.7, music: 0.5, effects: 0.7, muted: false }
const listeners = new Set<(ctx: AudioContext, musicBus: GainNode) => void>()

const AudioContextClass: typeof AudioContext | undefined =
  typeof window !== 'undefined' ? (window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext) : undefined

/** True once sound can play (the context exists and runs). */
export const audioReady = (): boolean => engine !== null && engine.ctx.state === 'running'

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
  const e: Engine = { ctx, master, music, effects, noise, playing: [], lastPlayed: new Map() }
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
  set(e.music.gain, volumes.music ** 2)
  set(e.effects.gain, volumes.effects ** 2)
}

/** The volumes (from the settings). */
export function setVolumes(next: Volumes): void {
  volumes = next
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
    osc.frequency.setValueAtTime((voice.freq ?? 440) * pitch, start)
    if (voice.to !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(1, voice.to * pitch), start + (voice.sweep ?? attack + decay))
    if (voice.detune) osc.detune.value = voice.detune
    source = osc
  }
  let head: AudioNode = source
  if (voice.filter) {
    const filter = ctx.createBiquadFilter()
    filter.type = voice.filter.type
    filter.frequency.setValueAtTime(voice.filter.freq * pitch, start)
    if (voice.filter.to !== undefined) filter.frequency.exponentialRampToValueAtTime(Math.max(1, voice.filter.to * pitch), end)
    filter.Q.value = voice.filter.q ?? 1
    source.connect(filter)
    head = filter
  }
  head.connect(env)
  source.start(start)
  source.stop(end + 0.02)
  sources.push(source)
  return end
}

/** True if a sound started in the last few milliseconds (so a button's click can give way to it). */
export const soundJustPlayed = (): boolean => performance.now() - lastStart < 30

/** For tests: forget the context. */
export function resetAudioForTests(): void {
  engine = null
  listeners.clear()
}
