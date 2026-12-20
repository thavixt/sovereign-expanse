// The music player: plays the pieces of compose.ts with instruments made in code, through a
// shared reverb, on the music bus. A scheduler looks ahead and queues notes on the audio
// clock, so the timing stays steady whatever the frame rate. Changing pieces crossfades.
import { createPiece, midiToFreq, seededRandom, type Instrument, type Note, type Piece, type PieceId } from './compose'
import { onAudioStart, setMusicOverride } from './engine'

/** Notes are queued this far ahead (s)… */
const LOOKAHEAD = 0.3
/** …by a timer this often (ms). */
const TIMER = 60
/** Changing pieces fades over this long (s); cues come in faster. */
const CROSSFADE = 2.5
const CUE_FADE = 0.4
/** The story's music (the cinematics) always plays at this music volume, whatever the Music setting (Mute still silences it). */
export const STORY_MUSIC_VOLUME = 0.55

interface Playing {
  id: PieceId
  piece: Piece
  rng: () => number
  gain: GainNode
  step: number
  /** When the next step is due (audio clock). */
  next: number
  /** Fading out: removed after this time. */
  until: number | null
}

interface Kit {
  ctx: AudioContext
  /** Straight to the music bus, and to the reverb. */
  bus: GainNode
  reverb: ConvolverNode
  noise: AudioBuffer
}

let kit: Kit | null = null
let playing: Playing[] = []
let wanted: PieceId | null = null
let timer: ReturnType<typeof setInterval> | null = null
let seed = 1

onAudioStart((ctx, bus) => {
  kit = createKit(ctx, bus)
  if (wanted) start(wanted)
})

/** Which piece should play (null: silence). Changing it crossfades; asking for the playing piece does nothing. */
export function playMusic(id: PieceId | null): void {
  if (id === wanted) return
  wanted = id
  setMusicOverride(id === 'story' ? STORY_MUSIC_VOLUME : null)
  if (kit) start(id)
}

function start(id: PieceId | null): void {
  const k = kit!
  const now = k.ctx.currentTime
  const cue = id === 'victory' || id === 'defeat'
  const fade = cue ? CUE_FADE : CROSSFADE
  for (const p of playing) {
    if (p.until !== null) continue
    p.gain.gain.cancelScheduledValues(now)
    p.gain.gain.setValueAtTime(p.gain.gain.value, now)
    p.gain.gain.linearRampToValueAtTime(0, now + fade)
    p.until = now + fade
  }
  if (id) {
    const piece = createPiece(id)
    const gain = k.ctx.createGain()
    gain.gain.setValueAtTime(0, now)
    gain.gain.linearRampToValueAtTime(piece.volume, now + (cue ? 0.05 : fade))
    gain.connect(k.bus)
    playing.push({ id, piece, rng: seededRandom(seed++), gain, step: 0, next: now + 0.1, until: null })
  }
  timer ??= setInterval(schedule, TIMER)
}

function schedule(): void {
  const k = kit
  if (!k) return
  const now = k.ctx.currentTime
  for (const p of playing) {
    if (p.until !== null && now > p.until) {
      p.gain.disconnect()
      continue
    }
    const stepLength = 60 / p.piece.bpm / p.piece.stepsPerBeat
    // After the page was hidden (the clock stopped), carry on from now rather than catching up.
    if (p.next < now - 1) p.next = now
    while (p.next < now + LOOKAHEAD && (p.piece.length === undefined || p.step < p.piece.length)) {
      if (p.until === null || p.next < p.until) {
        for (const note of p.piece.notesAt(p.step, p.rng)) playNote(k, note, p.next, stepLength, p.gain)
      }
      p.step++
      p.next += stepLength
    }
  }
  playing = playing.filter((p) => p.until === null || now <= p.until)
  if (playing.length === 0 && timer !== null) {
    clearInterval(timer)
    timer = null
  }
}

function createKit(ctx: AudioContext, bus: GainNode): Kit {
  const musicBus = ctx.createGain()
  musicBus.connect(bus)
  // A reverb made in code: 3.5 s of stereo noise fading away.
  const reverb = ctx.createConvolver()
  const length = Math.floor(ctx.sampleRate * 3.5)
  const impulse = ctx.createBuffer(2, length, ctx.sampleRate)
  const rng = seededRandom(7)
  for (let channel = 0; channel < 2; channel++) {
    const data = impulse.getChannelData(channel)
    for (let i = 0; i < length; i++) data[i] = (rng() * 2 - 1) * (1 - i / length) ** 2.6
  }
  reverb.buffer = impulse
  const wet = ctx.createGain()
  wet.gain.value = 0.55
  reverb.connect(wet)
  wet.connect(bus)
  const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
  const data = noise.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = rng() * 2 - 1
  return { ctx, bus: musicBus, reverb, noise }
}

/** How much of each instrument goes to the reverb. */
const REVERB_SEND: Record<Instrument, number> = { pad: 0.6, drone: 0.5, bell: 0.8, pluck: 0.3, bass: 0.05, stab: 0.35, kick: 0.05, snare: 0.25, hat: 0.1 }

/** Plays one note of a piece through `out` (the piece's gain), starting at `time`. */
function playNote(k: Kit, note: Note, time: number, stepLength: number, out: GainNode): void {
  const { ctx } = k
  const length = note.steps * stepLength
  const env = ctx.createGain()
  env.connect(out)
  const send = ctx.createGain()
  send.gain.value = REVERB_SEND[note.instrument]
  env.connect(send)
  send.connect(k.reverb)
  const v = note.velocity
  const nodes: AudioScheduledSourceNode[] = []
  const osc = (type: OscillatorType, freq: number, detune = 0) => {
    const o = ctx.createOscillator()
    o.type = type
    o.frequency.value = freq
    o.detune.value = detune
    nodes.push(o)
    return o
  }
  const filter = (type: BiquadFilterType, freq: number, q = 0.7) => {
    const f = ctx.createBiquadFilter()
    f.type = type
    f.frequency.value = freq
    f.Q.value = q
    return f
  }
  const noise = () => {
    const n = ctx.createBufferSource()
    n.buffer = k.noise
    nodes.push(n)
    return n
  }
  /** Rise over `attack`, hold, then fade over `release` after `hold`. */
  const shape = (attack: number, hold: number, release: number, level = v) => {
    env.gain.setValueAtTime(0, time)
    env.gain.linearRampToValueAtTime(level, time + attack)
    env.gain.setValueAtTime(level, time + Math.max(attack, hold))
    env.gain.linearRampToValueAtTime(0, time + Math.max(attack, hold) + release)
    return time + Math.max(attack, hold) + release
  }
  /** Quick strike, then decay. */
  const strike = (decay: number, level = v) => {
    env.gain.setValueAtTime(0, time)
    env.gain.linearRampToValueAtTime(level, time + 0.004)
    env.gain.exponentialRampToValueAtTime(0.0001, time + decay)
    return time + decay
  }

  let end: number
  switch (note.instrument) {
    case 'pad': {
      const f = filter('lowpass', 900)
      f.connect(env)
      for (const n of note.notes) for (const d of [-7, 7]) osc('sawtooth', midiToFreq(n), d).connect(f)
      end = shape(1.6, length, 1.8, v / note.notes.length)
      break
    }
    case 'drone': {
      const f = filter('lowpass', 400)
      f.connect(env)
      for (const n of note.notes) {
        osc('sine', midiToFreq(n)).connect(f)
        osc('triangle', midiToFreq(n), 5).connect(f)
      }
      end = shape(3, length, 3, v / note.notes.length)
      break
    }
    case 'bell': {
      const f = midiToFreq(note.notes[0])
      const partial = (ratio: number, level: number) => {
        const g = ctx.createGain()
        g.gain.value = level
        g.connect(env)
        osc('sine', f * ratio).connect(g)
      }
      partial(1, 1)
      partial(2.01, 0.25)
      partial(3.98, 0.08)
      end = strike(Math.max(1.5, length * 1.5))
      break
    }
    case 'pluck': {
      const f = filter('lowpass', 2600, 2)
      f.frequency.setValueAtTime(2600, time)
      f.frequency.exponentialRampToValueAtTime(300, time + 0.2)
      f.connect(env)
      osc('sawtooth', midiToFreq(note.notes[0])).connect(f)
      end = strike(0.25)
      break
    }
    case 'bass': {
      const f = filter('lowpass', 420, 3)
      f.connect(env)
      osc('sawtooth', midiToFreq(note.notes[0])).connect(f)
      osc('triangle', midiToFreq(note.notes[0])).connect(env)
      end = strike(length * 0.95)
      break
    }
    case 'stab': {
      const f = filter('lowpass', 500, 4)
      f.frequency.setValueAtTime(500, time)
      f.frequency.linearRampToValueAtTime(2400, time + 0.06)
      f.frequency.exponentialRampToValueAtTime(400, time + 0.5)
      f.connect(env)
      for (const n of note.notes) osc('sawtooth', midiToFreq(n), n % 2 ? 6 : -6).connect(f)
      end = strike(0.6, v / note.notes.length)
      break
    }
    case 'kick': {
      const o = osc('sine', 150)
      o.frequency.setValueAtTime(150, time)
      o.frequency.exponentialRampToValueAtTime(42, time + 0.18)
      o.connect(env)
      end = strike(0.32)
      break
    }
    case 'snare': {
      const f = filter('bandpass', 1900, 0.8)
      f.connect(env)
      noise().connect(f)
      osc('triangle', 185).connect(env)
      end = strike(0.17, v * 0.8)
      break
    }
    case 'hat': {
      const f = filter('highpass', 7500)
      f.connect(env)
      noise().connect(f)
      end = strike(0.045, v * 0.5)
      break
    }
  }
  for (const n of nodes) {
    n.start(time)
    n.stop(end + 0.05)
  }
  nodes[0]?.addEventListener('ended', () => {
    env.disconnect()
    send.disconnect()
  })
}
