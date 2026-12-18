// Numbers of the campaign's missions (campaign/missions.ts), by difficulty where it matters.
import type { Difficulty, ShipType } from '../types'

/** First Blood: the sentinels guarding the way out. */
export const FIRST_BLOOD_SENTINELS: Record<Difficulty, ShipType[]> = {
  easy: ['frigate', 'frigate'],
  normal: ['frigate', 'frigate', 'frigate'],
  hard: ['frigate', 'frigate', 'frigate', 'frigate'],
}

/** The Cage: the control world's guard (the Warden's Frigates in orbit, repaired by its Shipyard) and its Defense Batteries. */
export const CAGE_WARDEN: Record<Difficulty, { frigates: number; batteries: number }> = {
  easy: { frigates: 2, batteries: 1 },
  normal: { frigates: 3, batteries: 2 },
  hard: { frigates: 4, batteries: 2 },
}
/**
 * The Cage: Troop Transports the goal asks for. The control world starts full (at its cap, 21 on its
 * map), so its people stay as they are: three Brood transports (24 troops) outnumber them.
 */
export const CAGE_TRANSPORTS = 3
/** The Cage: what the player starts with. */
export const CAGE_START = { credits: 300, alloys: 250, frigates: 6 } as const
