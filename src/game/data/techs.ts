import type { PlanetType, TechId } from '../types'
import type { SpeciesId } from './species'

export const TECH_BRANCHES = ['economy', 'military', 'shipbuilding', 'expansion', 'superweapons'] as const
export type TechBranch = (typeof TECH_BRANCHES)[number]

/** Research cost by tier (economy and expansion have 4 tiers, military 6). */
export const TIER_COSTS = [120, 300, 600, 1000, 1600, 2400] as const
/** The shipbuilding branch: each tier unlocks a ship or helps a fleet, so it starts dearer. */
export const SHIPBUILDING_COSTS = [300, 600, 1000, 1600, 3000] as const
/** The superweapons cost more, by their own tiers (1–3). */
export const SUPERWEAPON_COSTS = [600, 1000, 1600] as const
/** Research cost by branch and tier. */
export const BRANCH_COSTS: Record<TechBranch, readonly number[]> = {
  economy: TIER_COSTS,
  military: TIER_COSTS,
  shipbuilding: SHIPBUILDING_COSTS,
  expansion: TIER_COSTS,
  superweapons: SUPERWEAPON_COSTS,
}
/**
 * What starting a tech costs, as shares of its research cost in credits and alloys: paid once, when
 * it first becomes the project. Economy is mostly credits, ships mostly alloys.
 */
export const RESEARCH_PRICE: Record<TechBranch | 'species', { credits: number; alloys: number }> = {
  economy: { credits: 1, alloys: 0.25 },
  expansion: { credits: 0.75, alloys: 0.5 },
  military: { credits: 0.5, alloys: 0.75 },
  shipbuilding: { credits: 0.5, alloys: 1 },
  superweapons: { credits: 1, alloys: 1 },
  species: { credits: 0.75, alloys: 0.75 },
}
/** A branch's first tier normally needs nothing; these need a tech from another branch. */
export const BRANCH_REQUIRES: Partial<Record<TechBranch, TechId>> = { shipbuilding: 'hardenedHulls', superweapons: 'targetingComputers' }

export interface TechDef {
  /** One of the TECH_BRANCHES, or 'species' for a species' own tech. */
  branch: TechBranch | 'species'
  /** 1–6. Each tier needs the one before it in the same branch. */
  tier: number
  cost: number
  requires: TechId | null
  /** Only empires of this species can research it. */
  species?: SpeciesId
}

/** Each species' own techs (docs/SPECIES.md): an early one, then a late one that needs it. */
export const SPECIES_TECHS: Record<SpeciesId, readonly [TechId, TechId]> = {
  concord: ['freePorts', 'grandEmbassy'],
  brood: ['spawningPools', 'bioShips'],
  lithari: ['resonantLattice', 'crystalHulls'],
  tidebound: ['tidalArchives', 'oceanSeeding'],
  choir: ['reclamation', 'remnantProtocols'],
}
/** Research cost of a species' early and late tech. */
export const SPECIES_TECH_COSTS = [300, 1600] as const

/** The tree, branch by branch, in tier order. */
export const TECH_TREE: Record<TechBranch, readonly TechId[]> = {
  economy: ['efficientMining', 'orbitalTrade', 'arcologyDesign', 'automatedLabs'],
  military: ['hardenedHulls', 'targetingComputers', 'planetaryShields', 'compositeArmor', 'plasmaWeapons', 'fieldRepairs'],
  shipbuilding: ['destroyerDesign', 'cruiserDesign', 'siegeMonitors', 'fleetLogistics', 'battleshipDesign'],
  expansion: ['improvedDrives', 'longRangeSensors', 'frontierMedicine', 'xenoterraforming'],
  superweapons: ['suicideBomber', 'planetaryLaser', 'atomicBomb'],
}

export const TECHS = Object.fromEntries([
  ...Object.entries(TECH_TREE).flatMap(([branch, ids]) =>
    ids.map((id, i) => [
      id,
      {
        branch: branch as TechBranch,
        tier: i + 1,
        cost: BRANCH_COSTS[branch as TechBranch][i],
        requires: i === 0 ? (BRANCH_REQUIRES[branch as TechBranch] ?? null) : ids[i - 1],
      },
    ]),
  ),
  ...Object.entries(SPECIES_TECHS).flatMap(([species, ids]) =>
    ids.map((id, i) => [id, { branch: 'species', tier: i + 1, cost: SPECIES_TECH_COSTS[i], requires: i === 0 ? null : ids[0], species: species as SpeciesId }]),
  ),
]) as Record<TechId, TechDef>

/** What each tech does (see research.ts → modifiersOf). */
export const TECH_EFFECTS = {
  /** efficientMining: extra alloys per staffed Mine. */
  mineBonus: 0.5,
  /** orbitalTrade: extra credits per staffed Trade Hub. */
  tradeBonus: 1,
  /** arcologyDesign: extra population cap per Habitat Dome. */
  domeBonus: 2,
  /** automatedLabs: Research Labs need no workers. */
  /** hardenedHulls: ship hull multiplier. */
  hullMultiplier: 1.2,
  /** targetingComputers: ship attack multiplier. */
  attackMultiplier: 1.2,
  /** planetaryShields: planetary defense multiplier. */
  defenseMultiplier: 1.5,
  /** compositeArmor: a further ship hull multiplier (on top of Hardened Hulls). */
  armorMultiplier: 1.25,
  /** plasmaWeapons: a further ship attack multiplier (on top of Targeting Computers). */
  plasmaMultiplier: 1.25,
  /** fieldRepairs: share of max hull repaired per day when stopped outside battle, anywhere. */
  fieldRepairRate: 0.05,
  /** destroyerDesign, cruiserDesign, siegeMonitors, battleshipDesign: unlock ships (see SHIPS[…].requires). */
  /** fleetLogistics: ship upkeep multiplier. */
  shipUpkeepMultiplier: 0.75,
  /** improvedDrives: fleet speed multiplier. */
  speedMultiplier: 1.25,
  /** longRangeSensors: extra lanes of sensor range for colonies and ships. */
  sensorBonus: 1,
  /** frontierMedicine: population of new colonies… */
  colonyStartPopulation: 2,
  /** …and extra daily growth (on top of GROWTH_RATE). */
  growthBonus: 0.01,
  /** xenoterraforming: extra habitability for these planet types. */
  habitabilityBonus: 0.2,
  terraformedTypes: ['barren', 'ice'] as readonly PlanetType[],
  // The species' own techs:
  /** freePorts: merchants come this many times as often, and sell ships for this share of their price. */
  merchantChance: 2,
  merchantShipPrice: 0.75,
  /** grandEmbassy: attitude toward it of every rival at peace with it. */
  embassyAttitude: 20,
  /** spawningPools: Troop Transports cost this share. */
  transportPrice: 0.5,
  /** bioShips: share of max hull its ships heal a day, anywhere, in battle too. */
  bioRepairRate: 0.05,
  /** resonantLattice: Defense Batteries' defense multiplier. */
  batteryMultiplier: 1.5,
  /** crystalHulls: a further ship hull multiplier, and repairs this many times as fast. */
  crystalHullMultiplier: 1.15,
  crystalRepairMultiplier: 2,
  /** tidalArchives: share of a finished tech's cost put towards the next project. */
  archiveShare: 0.2,
  /** oceanSeeding: extra habitability for these planet types. */
  seedingBonus: 0.3,
  seededTypes: ['desert', 'ice'] as readonly PlanetType[],
  /** reclamation: share of a building's price given back when it is demolished. */
  reclaimShare: 0.5,
} as const
