// Every sound effect, as a recipe for engine.ts: voices made of an oscillator or noise, with a
// pitch (and a sweep), an envelope and a filter. Frequencies in Hz, times in seconds, gains
// 0–1. Tune by ear: in a dev build, `__sound('click')` in the console plays one.

export interface Voice {
  wave: OscillatorType | 'noise'
  /** Start frequency (oscillators only). */
  freq?: number
  /** Sweeps to this frequency… */
  to?: number
  /** …over this long (default: the whole voice). */
  sweep?: number
  /** Cents, for a slightly detuned second voice. */
  detune?: number
  /** Seconds after the sound starts. */
  delay?: number
  attack?: number
  /** Fade to silence over this long after the attack. */
  decay: number
  gain?: number
  filter?: { type: BiquadFilterType; freq: number; to?: number; q?: number }
}

export interface Sound {
  voices: Voice[]
  volume?: number
  /** Not played again within this long (default 0.04 s). */
  cooldown?: number
  /** At most this many of it play at once. */
  maxVoices?: number
  /** Random pitch change, ± this share (default 0.03). */
  jitter?: number
}

/** Notes of an arpeggio: each a voice a step later. */
const arpeggio = (freqs: number[], step: number, voice: Omit<Voice, 'freq' | 'delay'>): Voice[] =>
  freqs.map((freq, i) => ({ ...voice, freq, delay: i * step }))

export const SOUNDS = {
  // Interface.
  click: { voices: [{ wave: 'square', freq: 1800, decay: 0.025, gain: 0.5, filter: { type: 'lowpass', freq: 3500 } }], volume: 0.35, cooldown: 0.03 },
  toggleOn: { voices: [{ wave: 'sine', freq: 990, to: 620, decay: 0.09, gain: 0.8 }], volume: 0.4 },
  toggleOff: { voices: [{ wave: 'sine', freq: 620, to: 990, decay: 0.09, gain: 0.8 }], volume: 0.4 },
  open: {
    voices: [
      { wave: 'sine', freq: 420, to: 840, decay: 0.16, gain: 0.7 },
      { wave: 'triangle', freq: 1260, delay: 0.06, decay: 0.14, gain: 0.3 },
    ],
    volume: 0.3,
    cooldown: 0.08,
  },
  close: {
    voices: [
      { wave: 'sine', freq: 840, to: 420, decay: 0.14, gain: 0.7 },
      { wave: 'triangle', freq: 630, delay: 0.05, decay: 0.1, gain: 0.25 },
    ],
    volume: 0.28,
    cooldown: 0.08,
  },
  // A heavy weight set down on the ground: a deep thump, the dull knock of the impact, and a
  // little dirt settling after it.
  place: {
    voices: [
      { wave: 'sine', freq: 130, to: 38, sweep: 0.18, attack: 0.003, decay: 0.32, gain: 1 },
      { wave: 'noise', attack: 0.002, decay: 0.09, gain: 0.7, filter: { type: 'lowpass', freq: 520, to: 120 } },
      { wave: 'triangle', freq: 210, to: 90, attack: 0.002, decay: 0.05, gain: 0.35 },
      { wave: 'noise', delay: 0.06, attack: 0.02, decay: 0.16, gain: 0.12, filter: { type: 'bandpass', freq: 1100, q: 1.2 } },
    ],
    volume: 0.7,
    cooldown: 0.08,
  },
  refused: {
    voices: [
      { wave: 'square', freq: 170, decay: 0.08, gain: 0.6, filter: { type: 'lowpass', freq: 900 } },
      { wave: 'square', freq: 150, delay: 0.11, decay: 0.1, gain: 0.6, filter: { type: 'lowpass', freq: 900 } },
    ],
    volume: 0.4,
    cooldown: 0.25,
    jitter: 0,
  },
  cancel: { voices: [{ wave: 'triangle', freq: 640, to: 260, decay: 0.14, gain: 0.8 }], volume: 0.35 },

  // Game events (see gameSounds.ts).
  alert: {
    voices: [
      { wave: 'square', freq: 587, decay: 0.12, gain: 0.5, filter: { type: 'lowpass', freq: 2400 } },
      { wave: 'square', freq: 880, delay: 0.14, decay: 0.2, gain: 0.5, filter: { type: 'lowpass', freq: 2400 } },
    ],
    volume: 0.35,
    cooldown: 1.5,
    jitter: 0,
  },
  danger: {
    voices: [
      ...[0, 0.38, 0.76].map((delay): Voice => ({ wave: 'sine', freq: 98, delay, attack: 0.02, decay: 0.32, gain: 1 })),
      { wave: 'sawtooth', freq: 49, attack: 0.05, decay: 1.1, gain: 0.35, filter: { type: 'lowpass', freq: 260 } },
    ],
    volume: 0.6,
    cooldown: 2,
    jitter: 0,
  },
  loss: {
    voices: [440, 523.25, 659.25].map((freq): Voice => ({ wave: 'triangle', freq, to: freq * 0.89, attack: 0.03, decay: 1.4, gain: 0.5 })),
    volume: 0.45,
    cooldown: 2,
    jitter: 0,
  },
  success: { voices: arpeggio([523.25, 659.25, 783.99, 1046.5], 0.08, { wave: 'triangle', decay: 0.5, gain: 0.5 }), volume: 0.35, cooldown: 1.5, jitter: 0 },
  research: {
    voices: [
      ...arpeggio([1567.98, 2093, 2637, 3135.96], 0.06, { wave: 'sine', decay: 0.7, gain: 0.35 }),
      { wave: 'noise', attack: 0.05, decay: 0.6, gain: 0.15, filter: { type: 'highpass', freq: 6000 } },
    ],
    volume: 0.35,
    cooldown: 1.5,
    jitter: 0,
  },
  news: {
    voices: [
      { wave: 'sine', freq: 880, decay: 0.9, gain: 0.6 },
      { wave: 'sine', freq: 1318.5, delay: 0.12, decay: 0.9, gain: 0.45 },
    ],
    volume: 0.3,
    cooldown: 1.5,
    jitter: 0,
  },
  spy: {
    voices: [
      { wave: 'square', freq: 1250, decay: 0.035, gain: 0.5, filter: { type: 'lowpass', freq: 2200 } },
      { wave: 'square', freq: 940, delay: 0.09, decay: 0.035, gain: 0.5, filter: { type: 'lowpass', freq: 2200 } },
      { wave: 'square', freq: 1250, delay: 0.18, decay: 0.05, gain: 0.4, filter: { type: 'lowpass', freq: 2200 } },
    ],
    volume: 0.3,
    cooldown: 1.5,
    jitter: 0,
  },
  megaproject: {
    voices: [55, 82.41, 110, 164.81].map(
      (freq, i): Voice => ({ wave: 'sawtooth', freq, detune: i * 4, attack: 0.7, decay: 2, gain: 0.35, filter: { type: 'lowpass', freq: 180, to: 1600, q: 2 } }),
    ),
    volume: 0.45,
    cooldown: 3,
    jitter: 0,
  },

  // Orders.
  engage: {
    voices: [
      { wave: 'noise', attack: 0.08, decay: 0.5, gain: 0.6, filter: { type: 'bandpass', freq: 350, to: 2200, q: 1.5 } },
      { wave: 'sine', freq: 90, to: 170, attack: 0.05, decay: 0.45, gain: 0.6 },
    ],
    volume: 0.45,
    cooldown: 0.25,
  },
  arrive: {
    voices: [
      { wave: 'sine', freq: 233, to: 175, decay: 0.4, gain: 0.7 },
      { wave: 'triangle', freq: 349, delay: 0.06, decay: 0.3, gain: 0.25 },
    ],
    volume: 0.3,
    cooldown: 1,
  },
  build: {
    voices: [
      { wave: 'square', freq: 520, decay: 0.045, gain: 0.45, filter: { type: 'lowpass', freq: 2800 } },
      { wave: 'square', freq: 780, delay: 0.055, decay: 0.06, gain: 0.45, filter: { type: 'lowpass', freq: 2800 } },
    ],
    volume: 0.3,
    cooldown: 0.06,
  },
  rush: {
    voices: [
      { wave: 'sawtooth', freq: 260, to: 1400, decay: 0.22, gain: 0.5, filter: { type: 'lowpass', freq: 2500 } },
      { wave: 'sine', freq: 1400, delay: 0.2, decay: 0.15, gain: 0.4 },
    ],
    volume: 0.3,
    cooldown: 0.15,
  },
  invade: {
    voices: [
      { wave: 'noise', attack: 0.05, decay: 0.7, gain: 0.7, filter: { type: 'lowpass', freq: 1200, to: 180 } },
      { wave: 'sine', freq: 80, to: 40, attack: 0.02, decay: 0.6, gain: 0.8 },
    ],
    volume: 0.5,
    cooldown: 0.5,
  },
  superweapon: {
    voices: [
      { wave: 'noise', attack: 0.03, decay: 2.8, gain: 1, filter: { type: 'lowpass', freq: 2400, to: 50 } },
      { wave: 'sine', freq: 64, to: 24, attack: 0.02, decay: 2.6, gain: 1 },
      { wave: 'sawtooth', freq: 1800, to: 90, decay: 0.6, gain: 0.25, filter: { type: 'lowpass', freq: 3000 } },
    ],
    volume: 0.75,
    cooldown: 1,
    jitter: 0,
  },

  // 2D battles (see battleSounds.ts).
  laserLight: {
    voices: [{ wave: 'square', freq: 1900, to: 480, decay: 0.09, gain: 0.5, filter: { type: 'lowpass', freq: 4200 } }],
    volume: 0.16,
    cooldown: 0.05,
    maxVoices: 4,
    jitter: 0.08,
  },
  // A big gun: two detuned beams sweeping down, a deep body under them, and a crackle of
  // discharge, longer and lower than the light laser.
  laserHeavy: {
    voices: [
      { wave: 'sawtooth', freq: 480, to: 70, sweep: 0.3, decay: 0.42, gain: 0.45, filter: { type: 'lowpass', freq: 1800, to: 300, q: 3 } },
      { wave: 'sawtooth', freq: 480, to: 70, sweep: 0.3, detune: 18, decay: 0.42, gain: 0.35, filter: { type: 'lowpass', freq: 1800, to: 300, q: 3 } },
      { wave: 'sine', freq: 140, to: 36, sweep: 0.35, attack: 0.004, decay: 0.45, gain: 0.9 },
      { wave: 'noise', attack: 0.003, decay: 0.18, gain: 0.3, filter: { type: 'lowpass', freq: 1400, to: 200 } },
    ],
    volume: 0.24,
    cooldown: 0.09,
    maxVoices: 3,
    jitter: 0.05,
  },
  cannon: {
    voices: [
      { wave: 'noise', decay: 0.22, gain: 0.8, filter: { type: 'lowpass', freq: 1600, to: 200 } },
      { wave: 'sine', freq: 130, to: 50, decay: 0.2, gain: 0.8 },
    ],
    volume: 0.3,
    cooldown: 0.06,
    maxVoices: 4,
    jitter: 0.08,
  },
  rifle: {
    voices: [{ wave: 'noise', decay: 0.045, gain: 0.8, filter: { type: 'bandpass', freq: 2600, q: 2 } }],
    volume: 0.14,
    cooldown: 0.035,
    maxVoices: 4,
    jitter: 0.15,
  },
  explosion: {
    voices: [
      { wave: 'noise', decay: 0.6, gain: 1, filter: { type: 'lowpass', freq: 900, to: 80 } },
      { wave: 'sine', freq: 95, to: 30, decay: 0.5, gain: 0.8 },
    ],
    volume: 0.4,
    cooldown: 0.05,
    maxVoices: 4,
    jitter: 0.1,
  },
  explosionBig: {
    voices: [
      { wave: 'noise', attack: 0.01, decay: 1.4, gain: 1, filter: { type: 'lowpass', freq: 1400, to: 45 } },
      { wave: 'sine', freq: 70, to: 22, decay: 1.2, gain: 1 },
    ],
    volume: 0.55,
    cooldown: 0.1,
    maxVoices: 3,
    jitter: 0.08,
  },
  victory: { voices: arpeggio([392, 523.25, 659.25, 783.99, 1046.5], 0.11, { wave: 'triangle', decay: 0.9, gain: 0.5 }), volume: 0.4, cooldown: 2, jitter: 0 },
  defeat: { voices: arpeggio([440, 392, 349.23, 293.66], 0.18, { wave: 'triangle', attack: 0.02, decay: 1.1, gain: 0.5 }), volume: 0.4, cooldown: 2, jitter: 0 },
} satisfies Record<string, Sound>

export type SoundId = keyof typeof SOUNDS
