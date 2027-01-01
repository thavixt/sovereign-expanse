// Every sound effect, as a recipe for engine.ts: voices made of an oscillator or noise, with a
// pitch (and a sweep), an envelope, a filter, and optionally frequency modulation (metallic,
// electric tones) and saturation (grit and punch). A sound can send some of itself to a reverb
// (`space`), so shots and blasts ring out. Frequencies in Hz, times in seconds, gains 0–1. Tune
// by ear: in a dev build, `__sound('click')` in the console plays one, and the dev gallery's
// Sounds tab has them all.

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
  /**
   * Frequency modulation (oscillators only): a sine at `ratio` × the voice's frequency bends its
   * pitch by up to `depth` × that frequency, gliding to `to` × by the end. Uneven ratios sound
   * metallic; a falling depth gives a bright zap that dulls.
   */
  fm?: { ratio: number; depth: number; to?: number }
  /** Saturation: 1 is mild warmth, 4 and more hard grit. */
  drive?: number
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
  /** How much of it goes to the reverb, 0–1 (default none). */
  space?: number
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
  // Engines spooling up: a rising whoosh over a humming, metallic drive tone.
  engage: {
    voices: [
      { wave: 'noise', attack: 0.08, decay: 0.5, gain: 0.6, filter: { type: 'bandpass', freq: 350, to: 2200, q: 1.5 } },
      { wave: 'sawtooth', freq: 70, to: 160, attack: 0.06, decay: 0.45, gain: 0.45, fm: { ratio: 1.5, depth: 0.4, to: 1.2 }, drive: 1.5, filter: { type: 'lowpass', freq: 500, to: 1800, q: 3 } },
    ],
    volume: 0.4,
    cooldown: 0.25,
    space: 0.25,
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
  // Drop pods: a falling whine through the air, then a heavy landing.
  invade: {
    voices: [
      { wave: 'sawtooth', freq: 1400, to: 300, attack: 0.02, decay: 0.35, gain: 0.2, fm: { ratio: 0.5, depth: 0.5, to: 0 }, filter: { type: 'bandpass', freq: 1600, to: 500, q: 2 } },
      { wave: 'noise', attack: 0.05, decay: 0.7, gain: 0.7, drive: 2, filter: { type: 'lowpass', freq: 1200, to: 180 } },
      { wave: 'sine', freq: 80, to: 32, delay: 0.25, attack: 0.002, decay: 0.5, gain: 0.9, drive: 1.5 },
    ],
    volume: 0.5,
    cooldown: 0.5,
    space: 0.35,
  },
  // Superweapons going off (with their effects on the map: render/superweaponFx.ts).
  // An atomic bomb: a white crack, a huge low boom, and a rumble rolling on as the fireball sinks.
  nuke: {
    voices: [
      { wave: 'noise', attack: 0.001, decay: 0.25, gain: 0.8, filter: { type: 'highpass', freq: 1800 } },
      { wave: 'sine', freq: 70, to: 14, attack: 0.005, decay: 3.4, gain: 1, drive: 3 },
      { wave: 'noise', attack: 0.02, decay: 4, gain: 1, drive: 4, filter: { type: 'lowpass', freq: 1600, to: 30 } },
      { wave: 'square', freq: 38, to: 18, attack: 0.02, decay: 3, gain: 0.35, filter: { type: 'lowpass', freq: 160, to: 40 } },
      // The shockwave's roar, coming in late.
      { wave: 'noise', delay: 0.35, attack: 0.4, decay: 2.2, gain: 0.35, filter: { type: 'bandpass', freq: 500, to: 120, q: 1.5 } },
    ],
    volume: 0.8,
    cooldown: 1,
    jitter: 0,
    space: 0.8,
  },
  // A Planet Cracker: the lance charges in a rising whine, the planet cracks and bursts, and debris
  // rattles away.
  shatter: {
    voices: [
      { wave: 'sawtooth', freq: 160, to: 1400, sweep: 1.1, attack: 0.9, decay: 0.25, gain: 0.25, fm: { ratio: 2.01, depth: 0.6 }, filter: { type: 'lowpass', freq: 3000 } },
      { wave: 'sine', freq: 220, to: 880, sweep: 1.1, attack: 1, decay: 0.15, gain: 0.3 },
      { wave: 'noise', delay: 1.1, attack: 0.001, decay: 0.3, gain: 0.9, drive: 3, filter: { type: 'highpass', freq: 1200 } },
      { wave: 'sine', delay: 1.1, freq: 58, to: 12, attack: 0.004, decay: 2.8, gain: 1, drive: 3 },
      { wave: 'noise', delay: 1.1, attack: 0.01, decay: 2.6, gain: 0.9, drive: 4, filter: { type: 'lowpass', freq: 2200, to: 40 } },
      // Rocks tumbling apart.
      { wave: 'noise', delay: 1.35, attack: 0.002, decay: 0.12, gain: 0.35, filter: { type: 'bandpass', freq: 900, q: 4 } },
      { wave: 'noise', delay: 1.55, attack: 0.002, decay: 0.15, gain: 0.3, filter: { type: 'bandpass', freq: 650, q: 4 } },
      { wave: 'noise', delay: 1.8, attack: 0.002, decay: 0.2, gain: 0.25, filter: { type: 'bandpass', freq: 450, q: 4 } },
    ],
    volume: 0.8,
    cooldown: 1,
    jitter: 0,
    space: 0.75,
  },
  // A Suicide Bomber: a sharp electric burst, a short plasma boom and crackling arcs.
  bomberBlast: {
    voices: [
      { wave: 'sawtooth', freq: 2600, to: 120, sweep: 0.4, attack: 0.001, decay: 0.5, gain: 0.35, fm: { ratio: 1.41, depth: 4, to: 0.2 }, filter: { type: 'lowpass', freq: 7000, to: 500 } },
      { wave: 'sine', freq: 90, to: 22, attack: 0.002, decay: 1.4, gain: 1, drive: 2.5 },
      { wave: 'noise', attack: 0.002, decay: 1.2, gain: 0.8, drive: 3, filter: { type: 'lowpass', freq: 3500, to: 80 } },
      { wave: 'square', delay: 0.08, freq: 1800, to: 600, attack: 0.001, decay: 0.6, gain: 0.08, fm: { ratio: 3.7, depth: 6 }, filter: { type: 'bandpass', freq: 2500, q: 2 } },
    ],
    volume: 0.72,
    cooldown: 0.5,
    jitter: 0.03,
    space: 0.6,
  },

  // 2D battles (see battleSounds.ts). Beams are made with FM (a bright, electric zap whose brightness falls away)
  // into a saturated beam, with a sub-bass push under every shot so even a light one has weight, and ring out in the
  // reverb. Each hit has its own sound, at the target: a blast, a deep punch and a ring or groan of hull metal.
  // A light beam (Frigates, Destroyers): a short dark transient, a zap falling into a saturated beam with a
  // metallic edge, a sub-bass push under it, and a buzzing tail that rings out.
  laserLight: {
    voices: [
      { wave: 'noise', attack: 0.001, decay: 0.04, gain: 0.35, filter: { type: 'bandpass', freq: 2400, q: 0.9 } },
      { wave: 'sine', freq: 2400, to: 420, sweep: 0.09, attack: 0.001, decay: 0.2, gain: 0.5, fm: { ratio: 1.41, depth: 2.4, to: 0.25 }, drive: 2 },
      { wave: 'sawtooth', freq: 520, to: 150, sweep: 0.18, attack: 0.003, decay: 0.26, gain: 0.35, fm: { ratio: 2.01, depth: 1.2, to: 0.15 }, drive: 2, filter: { type: 'lowpass', freq: 3200, to: 500, q: 3 } },
      { wave: 'sine', freq: 120, to: 45, sweep: 0.16, attack: 0.002, decay: 0.24, gain: 0.7, drive: 1.5 },
      { wave: 'noise', delay: 0.02, attack: 0.015, decay: 0.18, gain: 0.07, filter: { type: 'bandpass', freq: 4200, to: 1600, q: 3 } },
    ],
    volume: 0.2,
    cooldown: 0.05,
    maxVoices: 4,
    jitter: 0.07,
    space: 0.4,
  },
  // A big gun (Cruisers and heavier): a thick crack, a deep saturated beam with a metallic edge sweeping down, a
  // detuned growl, a long sub-bass punch and a plasma sizzle trailing off into the reverb.
  laserHeavy: {
    voices: [
      { wave: 'noise', attack: 0.001, decay: 0.07, gain: 0.55, drive: 2, filter: { type: 'bandpass', freq: 1800, q: 0.7 } },
      { wave: 'sawtooth', freq: 220, to: 55, sweep: 0.5, attack: 0.002, decay: 0.7, gain: 0.55, fm: { ratio: 2.01, depth: 3.2, to: 0.35 }, drive: 3, filter: { type: 'lowpass', freq: 3800, to: 260, q: 4 } },
      { wave: 'square', freq: 110, to: 34, sweep: 0.5, detune: 14, attack: 0.004, decay: 0.6, gain: 0.32, filter: { type: 'lowpass', freq: 800, to: 140 } },
      { wave: 'sine', freq: 80, to: 24, sweep: 0.45, attack: 0.002, decay: 0.65, gain: 1, drive: 2 },
      { wave: 'noise', delay: 0.04, attack: 0.03, decay: 0.5, gain: 0.13, filter: { type: 'bandpass', freq: 4600, to: 1200, q: 3 } },
    ],
    volume: 0.26,
    cooldown: 0.09,
    maxVoices: 3,
    jitter: 0.05,
    space: 0.55,
  },
  // A light beam striking a hull: a gritty burst, a solid bass punch and a short ring of metal.
  hitLight: {
    voices: [
      { wave: 'noise', delay: 0.012, attack: 0.001, decay: 0.2, gain: 0.85, drive: 3, filter: { type: 'lowpass', freq: 1600, to: 160 } },
      { wave: 'sine', freq: 95, to: 28, delay: 0.012, attack: 0.001, decay: 0.26, gain: 1, drive: 2.2 },
      { wave: 'sine', freq: 520, delay: 0.012, attack: 0.001, decay: 0.22, gain: 0.14, fm: { ratio: 1.414, depth: 1.8, to: 0 } },
    ],
    volume: 0.19,
    cooldown: 0.06,
    maxVoices: 3,
    jitter: 0.07,
    space: 0.4,
  },
  // A heavy beam striking a hull: a thick saturated blast, a deep punch with a long rumble, a low groan of
  // buckling metal and sparks scattering after it.
  hitHeavy: {
    voices: [
      { wave: 'noise', delay: 0.02, attack: 0.001, decay: 0.5, gain: 1, drive: 4, filter: { type: 'lowpass', freq: 1400, to: 60 } },
      { wave: 'sine', freq: 65, to: 17, delay: 0.02, attack: 0.001, decay: 0.7, gain: 1, drive: 2.8 },
      { wave: 'square', freq: 42, to: 20, delay: 0.02, attack: 0.004, decay: 0.6, gain: 0.32, filter: { type: 'lowpass', freq: 180, to: 50 } },
      { wave: 'sawtooth', freq: 190, to: 110, delay: 0.03, attack: 0.02, decay: 0.55, gain: 0.12, fm: { ratio: 1.73, depth: 2.5, to: 0.3 }, filter: { type: 'lowpass', freq: 900, to: 300 } },
      { wave: 'noise', delay: 0.06, attack: 0.01, decay: 0.35, gain: 0.08, filter: { type: 'bandpass', freq: 2400, to: 800, q: 2 } },
    ],
    volume: 0.3,
    cooldown: 0.08,
    maxVoices: 3,
    jitter: 0.05,
    space: 0.6,
  },
  // Ground battles: energy weapons, no gunpowder. A tank's (or turret's) laser cannon: a bright zap falling fast
  // into a heavy saturated beam, a sub-bass thump under it, and a short plasma hiss, ringing out.
  groundLaser: {
    voices: [
      { wave: 'sine', freq: 1600, to: 260, sweep: 0.12, attack: 0.002, decay: 0.2, gain: 0.55, fm: { ratio: 1.5, depth: 2.2, to: 0.2 }, drive: 1.5 },
      { wave: 'sawtooth', freq: 340, to: 95, sweep: 0.22, attack: 0.003, decay: 0.3, gain: 0.4, fm: { ratio: 2.01, depth: 1.5, to: 0.2 }, drive: 2, filter: { type: 'lowpass', freq: 2600, to: 320, q: 3 } },
      { wave: 'sine', freq: 90, to: 38, sweep: 0.2, attack: 0.002, decay: 0.28, gain: 0.8, drive: 1.5 },
      { wave: 'noise', delay: 0.02, attack: 0.02, decay: 0.2, gain: 0.08, filter: { type: 'bandpass', freq: 3800, to: 1400, q: 3 } },
    ],
    volume: 0.2,
    cooldown: 0.07,
    maxVoices: 4,
    jitter: 0.07,
    space: 0.45,
  },
  // Militia blasters: a lighter, higher bolt, short and clean (no crack), kept sparse: dozens fire at once.
  groundBlaster: {
    voices: [
      { wave: 'sine', freq: 2400, to: 620, sweep: 0.08, attack: 0.001, decay: 0.11, gain: 0.5, fm: { ratio: 1.41, depth: 1.8, to: 0.1 } },
      { wave: 'triangle', freq: 700, to: 300, sweep: 0.1, attack: 0.002, decay: 0.12, gain: 0.3, filter: { type: 'lowpass', freq: 2200, to: 600 } },
      { wave: 'sine', freq: 140, to: 70, attack: 0.001, decay: 0.08, gain: 0.35 },
    ],
    volume: 0.1,
    cooldown: 0.09,
    maxVoices: 3,
    jitter: 0.12,
    space: 0.35,
  },
  // A laser bolt bursting on the ground or a target: a muffled plasma blast, a deep punch and a short rumble.
  groundImpact: {
    voices: [
      { wave: 'noise', delay: 0.015, attack: 0.002, decay: 0.32, gain: 0.9, drive: 2.5, filter: { type: 'lowpass', freq: 1100, to: 70 } },
      { wave: 'sine', freq: 85, to: 26, delay: 0.015, attack: 0.002, decay: 0.38, gain: 0.9, drive: 2 },
      { wave: 'square', freq: 52, to: 26, delay: 0.015, attack: 0.005, decay: 0.3, gain: 0.2, filter: { type: 'lowpass', freq: 220, to: 60 } },
    ],
    volume: 0.2,
    cooldown: 0.07,
    maxVoices: 3,
    jitter: 0.08,
    space: 0.5,
  },
  // A ship or tank blowing apart: a dull crack, a deep saturated roar that rolls on, a sub-bass punch with a rumble
  // under it, and debris crackling after it, filling the reverb.
  explosion: {
    voices: [
      { wave: 'noise', attack: 0.001, decay: 0.08, gain: 0.55, drive: 2, filter: { type: 'bandpass', freq: 800, q: 0.8 } },
      { wave: 'noise', attack: 0.003, decay: 1.3, gain: 1, drive: 3.5, filter: { type: 'lowpass', freq: 1100, to: 32 } },
      { wave: 'sine', freq: 58, to: 15, attack: 0.002, decay: 1.2, gain: 1, drive: 2.5 },
      { wave: 'square', freq: 40, to: 18, attack: 0.005, decay: 1, gain: 0.38, filter: { type: 'lowpass', freq: 200, to: 50 } },
      { wave: 'noise', delay: 0.12, attack: 0.05, decay: 0.8, gain: 0.16, filter: { type: 'bandpass', freq: 1300, to: 420, q: 3 } },
    ],
    volume: 0.52,
    cooldown: 0.05,
    maxVoices: 4,
    jitter: 0.06,
    space: 0.6,
  },
  // A capital ship's reactor going up: the same, heavier and longer, the reactor's dying whine falling under it and
  // a long rolling rumble.
  explosionBig: {
    voices: [
      { wave: 'noise', attack: 0.001, decay: 0.12, gain: 0.65, drive: 2, filter: { type: 'bandpass', freq: 650, q: 0.8 } },
      { wave: 'noise', attack: 0.005, decay: 2.6, gain: 1, drive: 4.5, filter: { type: 'lowpass', freq: 1200, to: 24 } },
      { wave: 'sine', freq: 44, to: 12, attack: 0.003, decay: 2.3, gain: 1, drive: 3 },
      { wave: 'square', freq: 32, to: 14, attack: 0.01, decay: 2, gain: 0.42, filter: { type: 'lowpass', freq: 170, to: 40 } },
      { wave: 'sawtooth', freq: 460, to: 28, sweep: 1.8, attack: 0.01, decay: 1.8, gain: 0.16, fm: { ratio: 1.33, depth: 1, to: 0.1 }, filter: { type: 'lowpass', freq: 900, to: 70 } },
      { wave: 'noise', delay: 0.2, attack: 0.08, decay: 1.6, gain: 0.15, filter: { type: 'bandpass', freq: 1000, to: 320, q: 3 } },
    ],
    volume: 0.66,
    cooldown: 0.1,
    maxVoices: 3,
    jitter: 0.05,
    space: 0.7,
  },
  // Victory: a rising chord of warm, detuned synth brass. Defeat: the same falling, darker.
  victory: {
    voices: [0, 8].flatMap((detune) =>
      arpeggio([196, 293.66, 392, 587.33], 0.12, { wave: 'sawtooth', detune, attack: 0.03, decay: 1.4, gain: 0.3, filter: { type: 'lowpass', freq: 3000, to: 700, q: 1.5 } }),
    ),
    volume: 0.35,
    cooldown: 2,
    jitter: 0,
    space: 0.5,
  },
  defeat: {
    voices: [0, 8].flatMap((detune) =>
      arpeggio([293.66, 261.63, 233.08, 174.61], 0.2, { wave: 'sawtooth', detune, attack: 0.05, decay: 1.6, gain: 0.3, filter: { type: 'lowpass', freq: 1400, to: 300, q: 1.5 } }),
    ),
    volume: 0.35,
    cooldown: 2,
    jitter: 0,
    space: 0.5,
  },
} satisfies Record<string, Sound>

export type SoundId = keyof typeof SOUNDS
