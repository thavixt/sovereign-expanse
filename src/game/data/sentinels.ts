// The Dominion's sentinels (campaign missions only): guard fleets that hold their post. Rules in
// campaign/sentinels.ts.
import type { Difficulty, EmpireId, ShipType } from '../types'

/** The sentinels' pseudo-empire: in `state.empires` (fleets need an owner) but never in `empireOrder`. */
export const SENTINEL_ID = 'sentinels' as EmpireId
/** Their colour on the map and in battles (0xRRGGBB): the Pale Dominion's. */
export const SENTINEL_COLOR = 0xcbd5e1

/** First Blood: the sentinels guarding the way out, by difficulty. */
export const FIRST_BLOOD_SENTINELS: Record<Difficulty, ShipType[]> = {
  easy: ['frigate', 'frigate'],
  normal: ['frigate', 'frigate', 'frigate'],
  hard: ['frigate', 'frigate', 'frigate', 'frigate'],
}
