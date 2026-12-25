// The species (docs/SPECIES.md): each empire's people, with its own habitability, homeworld and
// trait (a bonus and a drawback, read through modifiersOf like a tech). Names are original.
import type { PlanetType, Temperament } from '../types'
import { HABITABILITY } from './planets'

export const SPECIES_IDS = ['concord', 'brood', 'lithari', 'tidebound', 'choir'] as const
export type SpeciesId = (typeof SPECIES_IDS)[number]

/**
 * The species the start screen offers first, and whose habitability empires without a species use
 * (older saves, and games started without one: rule tests). Those have no trait: the plain rules.
 */
export const DEFAULT_SPECIES: SpeciesId = 'concord'

/** What a trait changes; anything left out is as for everyone else. */
export interface Trait {
  /** Extra credits per staffed Trade Hub. */
  tradeHubBonus?: number
  /** Multiplies the credits trade agreements bring. */
  tradeIncome?: number
  /** It can't sign trade agreements (nor offer or accept them). */
  noTrade?: boolean
  /** Added to every rival's attitude toward it. */
  attitude?: number
  /** Multiplies its population growth rate. */
  growth?: number
  /** Its population doesn't grow by a share of itself: a flat number a day instead (`assembly`), plus `domePeople` per Habitat Dome finished. */
  assembled?: boolean
  /** People a day, with `assembled`. */
  assembly?: number
  /** People a finished Habitat Dome adds at once (with `assembled`). */
  domePeople?: number
  /** Crowded colonies don't lose morale. */
  noCrowding?: boolean
  /** Troops each Troop Transport lands (instead of TROOPS_PER_TRANSPORT). */
  troopsPerTransport?: number
  /** Multiplies its spy networks' growth. */
  spyGrowth?: number
  /** Multiplies its Mines' alloys. */
  mineOutput?: number
  /** Multiplies its Research Labs' research. */
  researchOutput?: number
  /** Multiplies its ships' hull. */
  hull?: number
  /** Multiplies its ships' speed. */
  speed?: number
  /** Multiplies its colonies' planetary defense. */
  defense?: number
  /** Extra lanes of sensor range. */
  sensorBonus?: number
  /** Its colonies' morale never falls below this. */
  moraleFloor?: number
  /** Epidemics never strike it. */
  noEpidemics?: boolean
  /** Morale at every colony while it is in a war (inAWar). */
  warMorale?: number
}

export interface Species {
  /** Max population per buildable tile, by planet type (gas giants stay 0). */
  habitability: Record<PlanetType, number>
  /** Its homeworld's type. */
  homeworld: Exclude<PlanetType, 'gas'>
  trait: Trait
  /** A rival's temperament is drawn with these weights. */
  temperaments: Record<Temperament, number>
}

export const SPECIES: Record<SpeciesId, Species> = {
  // Silver Tongues: traders and talkers.
  concord: {
    habitability: HABITABILITY,
    homeworld: 'terran',
    trait: { tradeHubBonus: 1, tradeIncome: 1.5, attitude: 10, warMorale: -10 },
    temperaments: { aggressive: 1, balanced: 2, peaceful: 2 },
  },
  // Hive: breeds fast and swarms; no use for trade or subtlety.
  brood: {
    habitability: { desert: 1.0, barren: 0.8, terran: 0.7, ocean: 0.3, ice: 0.3, gas: 0, volcanic: 0.4, toxic: 0.3, verdant: 0.8, crystal: 0.2 },
    homeworld: 'desert',
    trait: { growth: 1.5, noCrowding: true, troopsPerTransport: 8, noTrade: true, spyGrowth: 0.5 },
    temperaments: { aggressive: 3, balanced: 2, peaceful: 0 },
  },
  // Stone Patience: slow crystal minds, hard as their worlds.
  lithari: {
    habitability: { barren: 0.7, ice: 0.8, desert: 0.6, terran: 0.4, ocean: 0.2, gas: 0, volcanic: 0.8, toxic: 0.3, verdant: 0.2, crystal: 1.0 },
    homeworld: 'crystal',
    trait: { mineOutput: 1.5, hull: 1.2, defense: 1.25, growth: 0.6, speed: 0.9 },
    temperaments: { aggressive: 1, balanced: 3, peaceful: 1 },
  },
  // Deep Minds: amphibious scholars, out of their depth on dry worlds and in a ground war.
  tidebound: {
    habitability: { ocean: 1.2, terran: 0.9, ice: 0.6, desert: 0.3, barren: 0.1, gas: 0, volcanic: 0.1, toxic: 0.1, verdant: 0.8, crystal: 0.3 },
    homeworld: 'ocean',
    trait: { researchOutput: 1.25, sensorBonus: 1, troopsPerTransport: 4 },
    temperaments: { aggressive: 1, balanced: 2, peaceful: 2 },
  },
  // No Flesh: machine remnants, at home anywhere, built rather than born.
  choir: {
    habitability: { terran: 0.65, ocean: 0.65, desert: 0.65, ice: 0.65, barren: 0.65, gas: 0, volcanic: 0.65, toxic: 0.65, verdant: 0.75, crystal: 0.65 },
    homeworld: 'barren',
    trait: { assembled: true, assembly: 0.15, domePeople: 3, moraleFloor: 40, noEpidemics: true },
    temperaments: { aggressive: 2, balanced: 2, peaceful: 1 },
  },
}

/** An empire's species (the default for those without one). */
export const speciesOf = (empire: { species?: SpeciesId }): SpeciesId => empire.species ?? DEFAULT_SPECIES

const NO_TRAIT: Trait = {}

/** An empire's trait; none for an empire without a species. */
export const traitOf = (empire: { species?: SpeciesId }): Trait => (empire.species ? SPECIES[empire.species].trait : NO_TRAIT)
