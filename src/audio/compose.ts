// The music's compositions, as pure functions: for each step of a piece, the notes to play.
// music.ts turns them into sound. Each piece follows a chord progression and picks its melody
// with a seeded random generator, so it never repeats exactly but always sounds like itself,
// and the same seed always gives the same notes.

export type PieceId = 'title' | 'expanse' | 'story' | 'battle' | 'victory' | 'defeat'

export type Instrument = 'pad' | 'drone' | 'bell' | 'pluck' | 'bass' | 'stab' | 'kick' | 'snare' | 'hat'

export interface Note {
  instrument: Instrument
  /** MIDI note numbers (several for a chord; none for drums). */
  notes: number[]
  /** Length in steps. */
  steps: number
  /** 0–1. */
  velocity: number
}

export interface Piece {
  bpm: number
  /** Steps per beat (2: eighths, 4: sixteenths). */
  stepsPerBeat: number
  /** A cue ends after this many steps; pieces without one loop for ever. */
  length?: number
  /** Volume of the whole piece. */
  volume: number
  notesAt: (step: number, rng: () => number) => Note[]
}

/** A small seeded generator (mulberry32), separate from the game's. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const midiToFreq = (midi: number) => 440 * 2 ** ((midi - 69) / 12)

const pick = <T>(rng: () => number, items: readonly T[]): T => items[Math.floor(rng() * items.length)]
const note = (instrument: Instrument, notes: number[], steps: number, velocity: number): Note => ({ instrument, notes, steps, velocity })
const drum = (instrument: Instrument, velocity: number): Note => note(instrument, [], 1, velocity)

// Notes (MIDI): A2 = 45, A3 = 57, A4 = 69.
/** Expanse and Battle: A minor, i – VI – iv – v (Am, F, Dm, Em), as chord tones from the root. */
const MINOR_CHORDS = [
  [57, 60, 64],
  [53, 57, 60],
  [50, 53, 57],
  [52, 55, 59],
] as const
/** A minor pentatonic, for melodies. */
const A_MINOR_PENTATONIC = [69, 72, 74, 76, 79, 81, 84]
/** Title: D Lydian, I – II – vi – V (D, E, Bm, A). */
const LYDIAN_CHORDS = [
  [50, 54, 57, 61],
  [52, 56, 59],
  [47, 50, 54, 57],
  [45, 49, 52, 57],
] as const
const D_LYDIAN = [74, 76, 78, 80, 81, 83, 85, 86, 88]
/** Story: D minor, i – VI – III – VII (Dm, B♭, F, C), low and open. */
const STORY_CHORDS = [
  [50, 57, 62, 65],
  [46, 53, 58, 62],
  [41, 48, 57, 60],
  [48, 55, 60, 64],
] as const
/** D minor pentatonic, in the middle register, for a few soft notes. */
const D_MINOR_PENTATONIC = [62, 65, 67, 69, 72, 74, 77]

/** Melody that moves mostly by small steps through a scale. */
function wander(scale: readonly number[]) {
  let at = Math.floor(scale.length / 2)
  return (rng: () => number) => {
    const move = pick(rng, [-2, -1, -1, 0, 1, 1, 2])
    at = Math.max(0, Math.min(scale.length - 1, at + move))
    return scale[at]
  }
}

function expanse(): Piece {
  const melody = wander(A_MINOR_PENTATONIC)
  // Whether the current four bars have a melody (long silences are part of it).
  let singing = false
  return {
    bpm: 55,
    stepsPerBeat: 2,
    volume: 0.8,
    notesAt: (step, rng) => {
      const out: Note[] = []
      const chordStep = step % 16
      const chord = MINOR_CHORDS[Math.floor(step / 16) % 4]
      if (step % 64 === 0) out.push(note('drone', [33, 40], 66, 0.55))
      if (chordStep === 0) out.push(note('pad', [chord[0] - 12, ...chord], 18, 0.42))
      if (step % 32 === 0) singing = rng() < 0.6
      if (singing && step % 2 === 0 && rng() < 0.3) out.push(note('bell', [melody(rng)], 4, 0.3 + rng() * 0.15))
      return out
    },
  }
}

/**
 * Story: under the narration of a cinematic. Slow, low and quiet: a drone, long pads two bars to a
 * chord, and now and then a soft bell, so nothing competes with the voice.
 */
function story(): Piece {
  const melody = wander(D_MINOR_PENTATONIC)
  return {
    bpm: 48,
    stepsPerBeat: 2,
    volume: 0.55,
    notesAt: (step, rng) => {
      const out: Note[] = []
      const chordStep = step % 16
      const chord = STORY_CHORDS[Math.floor(step / 16) % 4]
      if (step % 64 === 0) out.push(note('drone', [26, 33], 66, 0.5))
      if (chordStep === 0) out.push(note('pad', [chord[0] - 12, ...chord], 18, 0.38))
      if (chordStep % 4 === 2 && rng() < 0.2) out.push(note('bell', [melody(rng)], 6, 0.14 + rng() * 0.06))
      return out
    },
  }
}

/** Battle's arpeggio: indexes into the chord's tones, up and down. */
const ARPEGGIO = [0, 1, 2, 3, 4, 3, 2, 1]

function battle(): Piece {
  const melody = wander(A_MINOR_PENTATONIC)
  return {
    bpm: 110,
    stepsPerBeat: 4,
    volume: 0.75,
    notesAt: (step, rng) => {
      const out: Note[] = []
      const bar = step % 16
      const chordIndex = Math.floor(step / 32) % 4
      const chord = MINOR_CHORDS[chordIndex]
      const root = chord[0] - 24
      // Drums: kick on 1 and 3 (sometimes a push before 3), snare on 2 and 4, hats on the eighths.
      if (bar === 0 || bar === 8 || (bar === 6 && rng() < 0.3)) out.push(drum('kick', 0.9))
      if (bar === 4 || bar === 12) out.push(drum('snare', 0.7))
      // A fill at the end of every eight bars.
      if (step % 128 >= 124) out.push(drum('snare', 0.35 + (step % 4) * 0.12))
      if (step % 2 === 0) out.push(drum('hat', bar % 4 === 2 ? 0.45 : 0.25))
      // A driving bass on the eighths, jumping an octave.
      if (step % 2 === 0) out.push(note('bass', [[0, 0, 12, 0, 0, 0, 12, 7][(step / 2) % 8] + root], 2, 0.7))
      // Arpeggio on the sixteenths, up and down the chord.
      const tones = [...chord, chord[0] + 12, chord[1] + 12]
      out.push(note('pluck', [tones[ARPEGGIO[step % 8]]], 1, 0.28))
      if (step % 32 === 0) {
        out.push(note('pad', [...chord], 32, 0.25))
        out.push(note('stab', [chord[0] - 12, ...chord], 3, 0.5))
      }
      // A sparse, urgent melody in the second half of each chord.
      if (step % 32 >= 16 && step % 4 === 0 && rng() < 0.4) out.push(note('bell', [melody(rng)], 4, 0.25))
      return out
    },
  }
}

/** Softer the higher it goes, from C5 (72) up, down to half at about E6 (88), so high bells don't pierce. */
const softHigh = (midi: number, velocity: number) => velocity * Math.max(0.35, 1 - Math.max(0, midi - 72) * 0.035)

function title(): Piece {
  const melody = wander(D_LYDIAN)
  return {
    bpm: 70,
    stepsPerBeat: 2,
    volume: 0.8,
    notesAt: (step, rng) => {
      const out: Note[] = []
      const chordStep = step % 16
      const chord = LYDIAN_CHORDS[Math.floor(step / 16) % 4]
      if (step % 64 === 0) out.push(note('drone', [38, 45], 66, 0.45))
      if (chordStep === 0) out.push(note('pad', [chord[0] - 12, ...chord], 17, 0.4))
      // A gentle rising arpeggio of the chord, an octave up.
      if (chordStep < 8 && rng() < 0.85) {
        const pitch = chord[chordStep % chord.length] + 12 + (chordStep >= chord.length ? 12 : 0)
        out.push(note('bell', [pitch], 3, softHigh(pitch, 0.18)))
      }
      // The melody, in the second half of each chord, mostly rising.
      if (chordStep >= 8 && chordStep % 2 === 0 && rng() < 0.55) {
        const pitch = melody(rng)
        out.push(note('bell', [pitch], 4, softHigh(pitch, 0.3)))
      }
      return out
    },
  }
}

/** A short cue: an arpeggio over a chord, then silence. */
function cue(arpeggio: number[], chords: number[][], bpm: number): Piece {
  return {
    bpm,
    stepsPerBeat: 2,
    length: 32,
    volume: 0.9,
    notesAt: (step) => {
      const out: Note[] = []
      if (step < arpeggio.length) out.push(note('bell', [arpeggio[step]], 6, 0.4))
      const chord = chords[step / 8]
      if (step % 8 === 0 && chord) out.push(note('pad', chord, step === (chords.length - 1) * 8 ? 24 : 9, 0.45))
      if (step === 0) out.push(note('drone', [chords[0][0] - 12], 30, 0.4))
      return out
    },
  }
}

/** A fresh copy of a piece (pieces keep their melody's state). */
export function createPiece(id: PieceId): Piece {
  switch (id) {
    case 'title':
      return title()
    case 'expanse':
      return expanse()
    case 'story':
      return story()
    case 'battle':
      return battle()
    case 'victory':
      return cue([62, 66, 69, 74, 78, 81, 86], [[50, 54, 57, 62], [55, 59, 62, 67], [50, 54, 57, 62, 66]], 84)
    case 'defeat':
      return cue([81, 79, 76, 72, 69, 64], [[57, 60, 64], [53, 57, 60], [52, 55, 59], [45, 52, 57, 60]], 60)
  }
}

/** The first `steps` steps of a piece, for tests and inspection. */
export function compose(id: PieceId, seed: number, steps: number): Note[][] {
  const piece = createPiece(id)
  const rng = seededRandom(seed)
  return Array.from({ length: steps }, (_, step) => piece.notesAt(step, rng))
}
