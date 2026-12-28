import type { BuildingType, GalaxySize, ShipType } from '../types'

/**
 * Empire colours to choose from (0xRRGGBB); rivals take the ones the player didn't. There must be at least MAX_RIVALS + 1
 * (a test checks it). Ordered by hue, so the picker reads as a colour wheel. Chosen to tell apart at a glance in the
 * map's small names: lightness differs as well as hue, and every pair is at least 0.15 apart in OKLab (the old
 * palette of 11 had pairs at 0.08). Each has an emblem and a colour-blind stand-in (src/empireLook.ts).
 */
export const EMPIRE_COLORS = [
  0xef4444, // red
  0xfb923c, // orange
  0xfde047, // yellow
  0x4ade80, // green
  0x22d3ee, // cyan
  0x3b82f6, // blue
  0xc084fc, // purple
  0xf9a8d4, // pink
] as const

/** The player's colour unless they pick another. */
export const DEFAULT_EMPIRE_COLOR: number = 0xef4444

export const MIN_RIVALS = 1
export const MAX_RIVALS = 6
/**
 * Fewer rivals fit on small maps: on a tiny one, more would start next door to each other. Kept low on purpose: with
 * many empires the late game turns chaotic (was 1 / 3 / 4 / 7 / 10; older saves with more still load).
 */
export const MAX_RIVALS_BY_SIZE: Record<GalaxySize, number> = { tiny: 2, small: 3, medium: 4, large: 5, galactic: 6 }
/** The rival count the start screen picks for each size (about 8–14 systems per empire); the player can change it. */
export const DEFAULT_RIVALS_BY_SIZE: Record<GalaxySize, number> = { tiny: 1, small: 2, medium: 3, large: 4, galactic: 6 }

/** The longest name a player can give their empire. */
export const EMPIRE_NAME_MAX = 32
/** The longest name a colony can be given (rename.ts: free, by its owner). */
export const PLANET_NAME_MAX = 24

export const START_CREDITS = 200
export const START_ALLOYS = 100
/** With `GameOptions.richStart` (a dev switch), what each human empire starts with instead. */
export const RICH_START = { credits: 10_000, alloys: 10_000 } as const

export const HOMEWORLD_POPULATION = 4
/** Pre-built on every homeworld. The Mine goes on an ore tile. */
export const HOMEWORLD_BUILDINGS: readonly BuildingType[] = ['habitatDome', 'mine', 'tradeHub', 'shipyard']
/** Homeworlds are rerolled until they have at least this many plain tiles and one ore. */
export const HOMEWORLD_MIN_PLAIN = 15

/** How many lanes away colonies see (ships: see SHIPS[…].sensorRange). */
export const SENSOR_RANGE = 1

/** Ships every empire starts with, as one fleet at its homeworld. */
export const START_SHIPS: readonly ShipType[] = ['scout']

/** Renaming the empire in a game costs this many credits per unit of population in all its colonies, at least `min`. */
export const RENAME_COST = { perPopulation: 50, min: 500 } as const
