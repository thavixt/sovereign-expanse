import type { GalaxySize, StarType } from '../types'

export const SYSTEM_COUNT: Record<GalaxySize, number> = { tiny: 6, small: 24, medium: 40, large: 60, galactic: 100 }

/** Minimum distance between two stars (map units). */
export const MIN_STAR_DISTANCE = 100
/** Map area per star, in multiples of MIN_STAR_DISTANCEÂ˛: higher means a sparser map. */
export const AREA_PER_STAR = 3.2
/** Width / height of the galaxy's ellipse. */
export const GALAXY_ASPECT = 1.5

export const MIN_LANES = 2
export const MAX_LANES = 5
/** Extra lanes beyond the spanning tree: at most this many Ă— MIN_STAR_DISTANCE longâ€¦ */
export const EXTRA_LANE_MAX_LENGTH = 2.0
/** â€¦each kept with this probability, so maps differ in how connected they are. */
export const EXTRA_LANE_CHANCE = 0.75
/** A lane may not pass closer than this (Ă— MIN_STAR_DISTANCE) to a third star. */
export const LANE_STAR_CLEARANCE = 0.3

// One planet per system keeps the game simple: a system and its planet are one place.
export const PLANETS_PER_SYSTEM = { min: 1, max: 1 } as const

export const STAR_WEIGHTS: Record<StarType, number> = {
  yellow: 3,
  orange: 3,
  red: 4,
  white: 1.5,
  blue: 1,
}

/** Map colour of each star type (0xRRGGBB). */
export const STAR_COLORS: Record<StarType, number> = {
  yellow: 0xfde68a,
  orange: 0xfdba74,
  red: 0xfca5a5,
  white: 0xf1f5f9,
  blue: 0x93c5fd,
}

/**
 * Free flight (GameOptions.freeFlight, movement.ts): a fleet may fly straight to a system with no lane to it, up to
 * `range` median lane lengths away, `slowdown` times slower than along a lane of the same length. Lanes stay the
 * fast routes.
 */
export const FREE_FLIGHT = { range: 2, slowdown: 2 } as const

/**
 * Nebulae and asteroid fields (GameOptions.spaceTerrain). Nebulae come in clumps (each first system brings each
 * neighbour along at `nebulaSpread`): sight can't see into one from outside or past it, a sensor inside sees only its own
 * system, and a hop into or out of one takes `nebulaSlowdown` × as long. Asteroid fields are single systems: a hop
 * into or out of one takes `asteroidSlowdown` × as long, and Mines there make `asteroidMines` more alloys. Shares are
 * of the systems outside the home systems.
 */
export const SPACE_TERRAIN = {
  nebulaShare: 0.12,
  nebulaSpread: 0.55,
  nebulaSlowdown: 2,
  asteroidShare: 0.1,
  asteroidSlowdown: 1.5,
  asteroidMines: 0.5,
  /**
   * Battles in a system (not on lanes). Nebula: on a battle's first day, fleets stopped there for a day or more (hidden
   * from the newcomers) deal this many times their damage. Asteroid field: ships take this share of their damage (cover).
   */
  nebulaAmbush: 1.5,
  asteroidCover: 0.75,
} as const
