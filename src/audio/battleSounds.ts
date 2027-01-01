// The sounds of a 2D battle: each frame, the views hand over the battle, and what is new since
// the last frame (shots fired, hits, units destroyed, the end) is played, panned by where it
// happened. The engine's cooldowns and voice limits keep a big battle from turning into noise.
import { playSound } from './engine'
import type { SoundId } from './sounds'
import { ARENA, type BattleEnd } from '../tactical/engine'

/** How loud a volley's later guns are against its first. */
const VOLLEY_ECHO = 0.5
/** Ships at least this big (SHIP_SIZE) fire heavy lasers and explode loudly. */
const HEAVY_SIZE = 16

interface Shooting {
  x1: number
  /** Where it hits (shots are instant beams). */
  x2: number
  /** Ship battles: the shooter's size. */
  size?: number
  /** Ship battles: which gun of a big ship's volley fired it (after the first, softer: a broadside, not three times as loud). */
  volley?: number
  /** Ground battles: the shooter's kind (tanks, grav tanks and turrets fire laser cannon; Fortresses heavy lasers). */
  kind?: 'tank' | 'gravTank' | 'militia' | 'battery' | 'turret'
}

interface Wreck {
  x: number
  /** Ship size or ground unit size. */
  size: number
}

export interface BattleSoundInput {
  shots: readonly Shooting[]
  /** Wrecks so far, in the order they fell (only new ones are played). */
  destroyed: readonly Wreck[]
  ended: BattleEnd | null
}

/** −1 at the battlefield's left edge, 1 at its right, kept off the extremes. */
const panOf = (x: number) => Math.max(-0.8, Math.min(0.8, (x / ARENA.width) * 2 - 1))

const shotSound = (shot: Shooting): SoundId => {
  if (shot.kind) return shot.kind === 'militia' ? 'groundBlaster' : shot.kind === 'battery' ? 'laserHeavy' : 'groundLaser'
  return (shot.size ?? 0) >= HEAVY_SIZE ? 'laserHeavy' : 'laserLight'
}

/** The sound of a shot striking its target: ships' beams and the ground's heavy guns (militia bolts are too many). */
const hitSound = (shot: Shooting): SoundId | null => {
  if (shot.kind) return shot.kind === 'militia' ? null : shot.kind === 'battery' ? 'hitHeavy' : 'groundImpact'
  return (shot.size ?? 0) >= HEAVY_SIZE ? 'hitHeavy' : 'hitLight'
}

/** Within each sound, smaller ships sound higher. */
const shotPitch = (shot: Shooting) =>
  shot.size ? Math.max(0.7, Math.min(1.3, (shot.size >= HEAVY_SIZE ? 20 : 12) / shot.size)) : 1

/** Follows one battle: `update` plays what happened since its last call. */
export function battleSounds() {
  const heard = new WeakSet<object>()
  let wrecks = 0
  let ended = false
  return {
    update(battle: BattleSoundInput): void {
      for (const shot of battle.shots) {
        if (heard.has(shot)) continue
        heard.add(shot)
        const volume = shot.volley ? VOLLEY_ECHO : 1
        playSound(shotSound(shot), { pan: panOf(shot.x1), pitch: shotPitch(shot), volume })
        const hit = hitSound(shot)
        if (hit) playSound(hit, { pan: panOf(shot.x2), pitch: shotPitch(shot), volume })
      }
      for (const wreck of battle.destroyed.slice(wrecks)) {
        playSound(wreck.size >= HEAVY_SIZE ? 'explosionBig' : 'explosion', { pan: panOf(wreck.x) })
      }
      wrecks = battle.destroyed.length
      if (battle.ended && !ended) {
        ended = true
        playSound(battle.ended === 'defeat' ? 'defeat' : battle.ended === 'victory' ? 'victory' : 'news')
      }
    },
  }
}
