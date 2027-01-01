import type { PlanetType, TechId } from '../types'
import type { SpeciesId } from './species'

export const TECH_BRANCHES = ['economy', 'military', 'shipbuilding', 'expansion', 'superweapons'] as const
export type TechBranch = (typeof TECH_BRANCHES)[number]

/** Research cost by tier (economy and expansion have 4 tiers, military 6). */
export const TIER_COSTS = [120, 300, 600, 1000, 1600, 2400] as const
/** The shipbuilding branch: each tier unlocks a ship or helps a fleet, so it starts dearer. */
export const SHIPBUILDING_COSTS = [300, 600, 1000, 1000, 1600, 3000] as const
/** The superweapons cost more, by their own tiers (1–3). */
export const SUPERWEAPON_COSTS = [600, 1000, 1600] as const
/** Research cost by branch and tier. */
export const BRANCH_COSTS: Record<TechBranch, readonly number[]> = {
  economy: TIER_COSTS,
  // Defense Turrets ends the fork after Composite Armor (600), so every other tech keeps its cost.
  military: [120, 300, 600, 1000, 600, 1600, 2400],
  shipbuilding: SHIPBUILDING_COSTS,
  // Grav Tanks forks off Improved Drives, and the tank upgrades follow it on that lane, so every other tech keeps its cost.
  expansion: [120, 1000, 600, 1000, 1600, 300, 600, 1000],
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
/**
 * Each tier normally needs the one before it in its branch; these forks need an earlier one instead, so no branch is more
 * than five steps deep (the research panel's tree fits without scrolling). Costs still go by tier.
 */
export const TECH_REQUIRES: Partial<Record<TechId, TechId>> = {
  planetaryShields: 'hardenedHulls',
  plasmaWeapons: 'targetingComputers',
  fleetLogistics: 'destroyerDesign',
  longRangeSensors: 'improvedDrives',
}
/** Base techs that also need a tech from another branch (heavy hulls need the armour first). */
export const TECH_ALSO_REQUIRES: Partial<Record<TechId, TechId>> = { battleshipDesign: 'compositeArmor' }
/** A branch's first tier normally needs nothing; these need a tech from another branch. */
export const BRANCH_REQUIRES: Partial<Record<TechBranch, TechId>> = { shipbuilding: 'hardenedHulls', superweapons: 'targetingComputers' }

export interface TechDef {
  /** One of the TECH_BRANCHES, or 'species' for a species' own tech. */
  branch: TechBranch | 'species'
  /** 1–6, which sets its cost. Each tier needs the one before it in the same branch, unless TECH_REQUIRES forks it. */
  tier: number
  cost: number
  requires: TechId | null
  /** A second tech it needs (an upgrade: its branch's last base tech; a base tech: TECH_ALSO_REQUIRES). */
  alsoRequires?: TechId
  /** Only empires of this species can research it. */
  species?: SpeciesId
  /** An upgrade (docs/RESEARCH.md): the base tech it is a higher tier of, and its level (2, 3). */
  base?: TechId
  level?: number
  /** Researched again and again, a level each time (Empire.techLevels); never joins Empire.techs. */
  repeatable?: boolean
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
  economy: [
    'efficientMining',
    'orbitalTrade',
    'arcologyDesign',
    'automatedLabs'
  ],
  military: [
    'hardenedHulls',
    'targetingComputers',
    'planetaryShields',
    'compositeArmor',
    'defenseTurrets',
    'plasmaWeapons',
    'fieldRepairs'
  ],
  shipbuilding: [
    'destroyerDesign',
    'cruiserDesign',
    'battleshipDesign',
    'siegeMonitors',
    'fleetLogistics',
    'orbitalPlatforms'
  ],
  expansion: [
    'improvedDrives',
    'gravTanks',
    'tankPlating',
    'heavyCannons',
    'fireControl',
    'longRangeSensors',
    'frontierMedicine',
    'xenoterraforming'
  ],
  superweapons: [
    'suicideBomber',
    'planetaryLaser',
    'atomicBomb'
  ],
}

/** The branches with upgrades and a repeatable (not the superweapons). */
export type UpgradeBranch = Exclude<TechBranch, 'superweapons'>

/**
 * Higher tiers of base techs (docs/RESEARCH.md), each a tech of its own: level 2, then 3. Each needs
 * the tier before it and its branch's last base tech.
 */
export const TECH_UPGRADES: Partial<Record<TechId, readonly { id: TechId; cost: number }[]>> = {
  efficientMining: [{ id: 'efficientMining2', cost: 1000 }, { id: 'efficientMining3', cost: 1800 }],
  orbitalTrade: [{ id: 'orbitalTrade2', cost: 1000 }, { id: 'orbitalTrade3', cost: 1800 }],
  arcologyDesign: [{ id: 'arcologyDesign2', cost: 1400 }],
  targetingComputers: [{ id: 'targetingComputers2', cost: 2400 }, { id: 'targetingComputers3', cost: 3600 }],
  planetaryShields: [{ id: 'planetaryShields2', cost: 2400 }, { id: 'planetaryShields3', cost: 3600 }],
  fieldRepairs: [{ id: 'fieldRepairs2', cost: 3000 }],
  fleetLogistics: [{ id: 'fleetLogistics2', cost: 2400 }, { id: 'fleetLogistics3', cost: 3600 }],
  orbitalPlatforms: [{ id: 'orbitalPlatforms2', cost: 1600 }, { id: 'orbitalPlatforms3', cost: 2400 }],
  improvedDrives: [{ id: 'improvedDrives2', cost: 1000 }, { id: 'improvedDrives3', cost: 1800 }],
  longRangeSensors: [{ id: 'longRangeSensors2', cost: 1600 }],
  xenoterraforming: [{ id: 'xenoterraforming2', cost: 1400 }, { id: 'xenoterraforming3', cost: 2200 }],
}

/** Upgrades that open right after their base tech, without the branch's last base tech (alsoRequires). */
export const EARLY_UPGRADES: readonly TechId[] = ['orbitalPlatforms']

/** Each branch's repeatable and the cost of its first level; each level after costs REPEAT_COST_GROWTH times the one before. */
export const REPEATABLE_TECHS: Record<UpgradeBranch, { id: TechId; cost: number }> = {
  economy: { id: 'industrialOptimisation', cost: 1500 },
  military: { id: 'weaponCalibration', cost: 3000 },
  shipbuilding: { id: 'hullRefinement', cost: 3000 },
  expansion: { id: 'geneticAdaptation', cost: 1500 },
}
export const REPEAT_COST_GROWTH = 1.25

/** A branch's last base tech: what its upgrades and its repeatable need. */
const lastOf = (branch: TechBranch): TechId => TECH_TREE[branch][TECH_TREE[branch].length - 1]

export const TECHS = Object.fromEntries([
  ...Object.entries(TECH_TREE).flatMap(([branch, ids]) =>
    ids.map((id, i) => [
      id,
      {
        branch: branch as TechBranch,
        tier: i + 1,
        cost: BRANCH_COSTS[branch as TechBranch][i],
        requires: TECH_REQUIRES[id] ?? (i === 0 ? (BRANCH_REQUIRES[branch as TechBranch] ?? null) : ids[i - 1]),
        ...(TECH_ALSO_REQUIRES[id] ? { alsoRequires: TECH_ALSO_REQUIRES[id] } : {}),
      },
    ]),
  ),
  ...Object.entries(SPECIES_TECHS).flatMap(([species, ids]) =>
    ids.map((id, i) => [id, { branch: 'species', tier: i + 1, cost: SPECIES_TECH_COSTS[i], requires: i === 0 ? null : ids[0], species: species as SpeciesId }]),
  ),
  ...Object.entries(TECH_TREE).flatMap(([branch, ids]) =>
    ids.flatMap((base, tier) =>
      (TECH_UPGRADES[base] ?? []).map(({ id, cost }, i, upgrades) => [
        id,
        {
          branch,
          tier: tier + 1,
          cost,
          requires: i === 0 ? base : upgrades[i - 1].id,
          ...(EARLY_UPGRADES.includes(base) ? {} : { alsoRequires: lastOf(branch as TechBranch) }),
          base,
          level: i + 2,
        },
      ]),
    ),
  ),
  ...Object.entries(REPEATABLE_TECHS).map(([branch, { id, cost }]) => [
    id,
    { branch, tier: TECH_TREE[branch as TechBranch].length + 1, cost, requires: lastOf(branch as TechBranch), repeatable: true },
  ]),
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
  /** destroyerDesign, cruiserDesign, orbitalPlatforms, siegeMonitors, battleshipDesign: unlock ships (see SHIPS[…].requires). */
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
  // The tank upgrades (Expansion, after Grav Tanks): tanks, grav tanks and defense turrets in ground battles.
  /** tankPlating: hit points multiplier. heavyCannons: damage multiplier. fireControl: weapon range multiplier (2D only). */
  groundHpMultiplier: 1.25,
  groundDamageMultiplier: 1.25,
  groundRangeMultiplier: 1.25,
  /** tankPlating and heavyCannons each: an invader's troops count this many times over in a simulated invasion. */
  groundTroopsMultiplier: 1.15,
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

/**
 * What a tech with upgrades gives in all at each level (index 0: level 1, the base tech itself, as in
 * TECH_EFFECTS; then II, III). Plasma Weapons and Composite Armor still multiply on top.
 */
export const TECH_LEVEL_EFFECTS = {
  mineBonus: [TECH_EFFECTS.mineBonus, 1, 1.5],
  tradeBonus: [TECH_EFFECTS.tradeBonus, 2, 3],
  domeBonus: [TECH_EFFECTS.domeBonus, 4],
  attackMultiplier: [TECH_EFFECTS.attackMultiplier, 1.3, 1.4],
  defenseMultiplier: [TECH_EFFECTS.defenseMultiplier, 1.75, 2],
  fieldRepairRate: [TECH_EFFECTS.fieldRepairRate, 0.08],
  shipUpkeepMultiplier: [TECH_EFFECTS.shipUpkeepMultiplier, 0.65, 0.55],
  speedMultiplier: [TECH_EFFECTS.speedMultiplier, 1.35, 1.45],
  sensorBonus: [TECH_EFFECTS.sensorBonus, 2],
  /** orbitalPlatforms: space bases' hull and attack (the base tech only unlocks them). */
  baseMultiplier: [1, 1.25, 1.5],
  /** The planet types each level adds habitability to (the same bonus, TECH_EFFECTS.habitabilityBonus). */
  terraformedTypes: [TECH_EFFECTS.terraformedTypes, ['desert', 'toxic'], ['volcanic', 'crystal']] as readonly (readonly PlanetType[])[],
} as const

/** What each level of a repeatable adds (1 + this × level). */
export const REPEATABLE_EFFECTS = {
  /** industrialOptimisation: every building's output (Mines, Trade Hubs, Research Labs). */
  output: 0.03,
  /** weaponCalibration: ship attack. */
  attack: 0.03,
  /** hullRefinement: ship hull, ships already built too. */
  hull: 0.03,
  /** geneticAdaptation: every colony's population cap. */
  housing: 0.03,
} as const
