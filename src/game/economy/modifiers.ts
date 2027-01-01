// How finished techs, megaprojects and the species' trait change the rules, for one empire. Every rule that a tech affects reads
// its number from here (no imports from other simulation modules, so anything can use it).
import { COLONY_START_POPULATION, GROWTH_RATE, MIN_GROWTH } from '../data/economy'
import { SENSOR_RANGE } from '../data/empires'
import { TROOPS_PER_TRANSPORT } from '../data/combat'
import { SHIPS } from '../data/ships'
import { MEGAPROJECT_EFFECTS, type MegaprojectId } from '../data/megaprojects'
import { REPEATABLE_EFFECTS, TECH_EFFECTS, TECH_LEVEL_EFFECTS, TECH_UPGRADES } from '../data/techs'
import { traitOf } from '../data/species'
import type { Empire, PlanetType, ShipType, TechId } from '../types'

type HasTechs = Pick<Empire, 'techs'> & Partial<Pick<Empire, 'machines' | 'species' | 'techLevels'>>

export interface Modifiers {
  mineBonus: number
  tradeBonus: number
  domeBonus: number
  labsNeedWorkers: boolean
  hullMultiplier: number
  attackMultiplier: number
  /** Space bases' hull and attack, on top of the others (Orbital Platforms II, III). */
  baseMultiplier: number
  defenseMultiplier: number
  /** Share of max hull repaired per day when stopped outside battle, away from a Shipyard (0: none). */
  fieldRepairRate: number
  shipUpkeepMultiplier: number
  speedMultiplier: number
  /** Travel on the map only, not speed in 2D battles. */
  travelMultiplier: number
  /** Sees the whole galaxy. */
  seesAll: boolean
  /** Pays for everything in alloys, its credits frozen (money.ts). */
  paysInAlloys: boolean
  /** Its warships can bombard besieged colonies (combat/bombard.ts)… */
  lances: boolean
  /** …and its colonies can't be bombarded. */
  lanceProof: boolean
  sensorBonus: number
  /** Multiplies every building's output (Industrial Optimisation). */
  outputMultiplier: number
  /** Multiplies every colony's population cap (Genetic Adaptation). */
  housingMultiplier: number
  colonyStartPopulation: number
  growthRate: number
  habitabilityBonus: (type: PlanetType) => number
  // The species' trait (data/species.ts):
  /** Multiplies the credits trade agreements bring. */
  tradeIncomeMultiplier: number
  /** It can sign trade agreements. */
  trades: boolean
  /** Added to every rival's attitude toward it. */
  attitudeBonus: number
  /** Grows by a flat number a day (`minGrowth`), plus `domePeople` when a Habitat Dome is finished. */
  assembled: boolean
  /** The least a colony grows (or shrinks back to its cap) in a day. */
  minGrowth: number
  domePeople: number
  /** Crowded colonies lose no morale. */
  noCrowding: boolean
  troopsPerTransport: number
  /** Multiplies its spy networks' growth. */
  spyGrowthMultiplier: number
  /** Multiply its Mines' and Research Labs' output. */
  mineMultiplier: number
  researchMultiplier: number
  /** Its colonies' morale never falls below this. */
  moraleFloor: number
  /** Epidemics can strike it. */
  epidemics: boolean
  /** Morale at every colony while it is in a war (0: none). */
  warMorale: number
  // The species' own techs (SPECIES_TECHS):
  /** Multiplies the chance of a merchant event, and the price of a merchant's ships. */
  merchantChance: number
  merchantShipPrice: number
  /** Added to the attitude of every rival at peace with it. */
  embassyAttitude: number
  /** Multiplies the price of Troop Transports. */
  transportPrice: number
  /** Share of max hull its ships heal a day, anywhere, in battle too (0: none). */
  bioRepairRate: number
  /** Multiplies Defense Batteries' defense. */
  batteryMultiplier: number
  /** Multiplies the repair rate at Shipyards and in the field. */
  repairMultiplier: number
  /** Share of a finished tech's cost put towards the next project. */
  archiveShare: number
  /** Share of a building's price given back when it is demolished. */
  reclaimShare: number
  /** Colonies it invades keep their whole population. */
  keepsCapturedPopulation: boolean
  /** Ground battles (the tank upgrades): its tanks', grav tanks' and turrets' hit points, damage and range in 2D… */
  groundHpMultiplier: number
  groundDamageMultiplier: number
  groundRangeMultiplier: number
  /** …and how many times over its troops count in a simulated invasion. */
  groundTroopsMultiplier: number
}

export const hasTech = (empire: HasTechs, tech: TechId): boolean => empire.techs.includes(tech)

/** How far the empire has taken a base tech: 0 without it, 1 with it, then one more per upgrade (II, III). */
export function techLevel(empire: HasTechs, base: TechId): number {
  if (!hasTech(empire, base)) return 0
  return 1 + (TECH_UPGRADES[base] ?? []).filter((u) => hasTech(empire, u.id)).length
}

/** Levels reached in a repeatable tech. */
export const repeatLevel = (empire: Partial<Pick<Empire, 'techLevels'>>, tech: TechId): number => empire.techLevels?.[tech] ?? 0

/** A tech's effect at a level (0: `none`), from its list by level. */
const atLevel = <T>(values: readonly T[], level: number, none: T): T => (level === 0 ? none : values[Math.min(level, values.length) - 1])

/**
 * The last modifiers worked out for each techs array, with the other inputs they came from. State is never
 * mutated, so an empire keeps the same arrays until its techs, levels, machines or species change, and the
 * many calls in between (every ship's speed, sight and upkeep, every colony report) reuse one result.
 */
const cache = new WeakMap<readonly TechId[], { machines: HasTechs['machines']; techLevels: HasTechs['techLevels']; species: HasTechs['species']; mods: Modifiers }>()

/** Every bonus the empire's techs, machines and species give it. The result is shared: never change it. */
export function modifiersOf(empire: HasTechs): Modifiers {
  const hit = cache.get(empire.techs)
  if (hit && hit.machines === empire.machines && hit.techLevels === empire.techLevels && hit.species === empire.species) return hit.mods
  const mods = computeModifiers(empire)
  cache.set(empire.techs, { machines: empire.machines, techLevels: empire.techLevels, species: empire.species, mods })
  return mods
}

function computeModifiers(empire: HasTechs): Modifiers {
  const has = (tech: TechId) => hasTech(empire, tech)
  const level = (base: TechId) => techLevel(empire, base)
  const repeats = (tech: TechId) => repeatLevel(empire, tech)
  const l = TECH_LEVEL_EFFECTS
  const r = REPEATABLE_EFFECTS
  const terraformed = l.terraformedTypes.slice(0, level('xenoterraforming')).flat()
  const holds = (machine: MegaprojectId) => empire.machines?.includes(machine) ?? false
  const e = TECH_EFFECTS
  const trait = traitOf(empire)
  return {
    mineBonus: atLevel(l.mineBonus, level('efficientMining'), 0),
    tradeBonus: atLevel(l.tradeBonus, level('orbitalTrade'), 0) + (trait.tradeHubBonus ?? 0),
    domeBonus: atLevel(l.domeBonus, level('arcologyDesign'), 0),
    labsNeedWorkers: !has('automatedLabs'),
    hullMultiplier:
      (has('hardenedHulls') ? e.hullMultiplier : 1) * (has('compositeArmor') ? e.armorMultiplier : 1) * (has('crystalHulls') ? e.crystalHullMultiplier : 1) *
      (trait.hull ?? 1) *
      (1 + r.hull * repeats('hullRefinement')),
    attackMultiplier:
      atLevel(l.attackMultiplier, level('targetingComputers'), 1) * (has('plasmaWeapons') ? e.plasmaMultiplier : 1) * (1 + r.attack * repeats('weaponCalibration')),
    baseMultiplier: atLevel(l.baseMultiplier, level('orbitalPlatforms'), 1),
    defenseMultiplier: atLevel(l.defenseMultiplier, level('planetaryShields'), 1) * (holds('aegis') ? MEGAPROJECT_EFFECTS.defenseMultiplier : 1) * (trait.defense ?? 1),
    fieldRepairRate: atLevel(l.fieldRepairRate, level('fieldRepairs'), 0),
    shipUpkeepMultiplier: atLevel(l.shipUpkeepMultiplier, level('fleetLogistics'), 1),
    speedMultiplier: atLevel(l.speedMultiplier, level('improvedDrives'), 1) * (trait.speed ?? 1),
    travelMultiplier: holds('lightspeed') ? MEGAPROJECT_EFFECTS.travelMultiplier : 1,
    seesAll: holds('deepSpaceArray'),
    paysInAlloys: holds('cryptocurrency'),
    lances: holds('orbitalLances'),
    lanceProof: holds('aegis'),
    sensorBonus: atLevel(l.sensorBonus, level('longRangeSensors'), 0) + (trait.sensorBonus ?? 0),
    outputMultiplier: 1 + r.output * repeats('industrialOptimisation'),
    housingMultiplier: 1 + r.housing * repeats('geneticAdaptation'),
    colonyStartPopulation: has('frontierMedicine') ? e.colonyStartPopulation : COLONY_START_POPULATION,
    growthRate: trait.assembled ? 0 : (GROWTH_RATE + (has('frontierMedicine') ? e.growthBonus : 0)) * (trait.growth ?? 1),
    habitabilityBonus: (type) =>
      (terraformed.includes(type) ? e.habitabilityBonus : 0) + (has('oceanSeeding') && e.seededTypes.includes(type) ? e.seedingBonus : 0),
    tradeIncomeMultiplier: trait.tradeIncome ?? 1,
    trades: !trait.noTrade,
    attitudeBonus: trait.attitude ?? 0,
    assembled: trait.assembled ?? false,
    minGrowth: trait.assembled ? (trait.assembly ?? MIN_GROWTH) : MIN_GROWTH,
    domePeople: trait.domePeople ?? 0,
    noCrowding: trait.noCrowding ?? false,
    troopsPerTransport: trait.troopsPerTransport ?? TROOPS_PER_TRANSPORT,
    spyGrowthMultiplier: trait.spyGrowth ?? 1,
    mineMultiplier: trait.mineOutput ?? 1,
    researchMultiplier: trait.researchOutput ?? 1,
    moraleFloor: trait.moraleFloor ?? 0,
    epidemics: !trait.noEpidemics,
    warMorale: trait.warMorale ?? 0,
    merchantChance: has('freePorts') ? e.merchantChance : 1,
    merchantShipPrice: has('freePorts') ? e.merchantShipPrice : 1,
    embassyAttitude: has('grandEmbassy') ? e.embassyAttitude : 0,
    transportPrice: has('spawningPools') ? e.transportPrice : 1,
    bioRepairRate: has('bioShips') ? e.bioRepairRate : 0,
    batteryMultiplier: has('resonantLattice') ? e.batteryMultiplier : 1,
    repairMultiplier: has('crystalHulls') ? e.crystalRepairMultiplier : 1,
    archiveShare: has('tidalArchives') ? e.archiveShare : 0,
    reclaimShare: has('reclamation') ? e.reclaimShare : 0,
    keepsCapturedPopulation: has('remnantProtocols'),
    groundHpMultiplier: has('tankPlating') ? e.groundHpMultiplier : 1,
    groundDamageMultiplier: has('heavyCannons') ? e.groundDamageMultiplier : 1,
    groundRangeMultiplier: has('fireControl') ? e.groundRangeMultiplier : 1,
    groundTroopsMultiplier: (has('tankPlating') ? e.groundTroopsMultiplier : 1) * (has('heavyCannons') ? e.groundTroopsMultiplier : 1),
  }
}

/** A ship's full hull for its empire (Hardened Hulls, Composite Armor). */
export const maxHull = (type: ShipType, empire: HasTechs): number =>
  SHIPS[type].hull * modifiersOf(empire).hullMultiplier * (SHIPS[type].stationary ? modifiersOf(empire).baseMultiplier : 1)

/** A ship's daily attack for its empire (Targeting Computers, Plasma Weapons). */
export const shipAttack = (type: ShipType, empire: HasTechs): number =>
  SHIPS[type].attack * modifiersOf(empire).attackMultiplier * (SHIPS[type].stationary ? modifiersOf(empire).baseMultiplier : 1)

/** A ship's daily upkeep in credits for its empire (Fleet Logistics). */
export const shipUpkeep = (type: ShipType, empire: HasTechs): number => SHIPS[type].upkeep * modifiersOf(empire).shipUpkeepMultiplier

/** A ship's speed in 2D battles, as lanes per day (Improved Drives). */
export const battleSpeed = (type: ShipType, empire: HasTechs): number => SHIPS[type].speed * modifiersOf(empire).speedMultiplier

/** Lanes per day of one ship type for its empire (Improved Drives, Lightspeed Travel). */
export const shipSpeed = (type: ShipType, empire: HasTechs): number => battleSpeed(type, empire) * modifiersOf(empire).travelMultiplier

/** How many lanes a ship sees (Long-Range Sensors). */
export const shipSensorRange = (type: ShipType, empire: HasTechs): number => SHIPS[type].sensorRange + modifiersOf(empire).sensorBonus

/** How many lanes a colony sees (Long-Range Sensors). */
export const colonySensorRange = (empire: HasTechs): number => SENSOR_RANGE + modifiersOf(empire).sensorBonus

/** Planetary Shields and the Aegis: multiplies a colony's whole planetary defense (base and batteries). */
export const defenseMultiplier = (empire: HasTechs): number => modifiersOf(empire).defenseMultiplier

