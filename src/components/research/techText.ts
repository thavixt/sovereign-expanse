// Parameters for each tech's effect text (`techEffect.<id>`), from the game's numbers.
import { TURRET } from '../../game/data/buildings'
import { GRAV } from '../../game/data/combat'
import { ALLOYS_PER_CREDIT } from '../../game/data/economy'
import { MEGAPROJECT_EFFECTS, type MegaprojectId } from '../../game/data/megaprojects'
import { ATOMIC_BOMBS, BASES_PER_PLANET, SHIP_LIMITS } from '../../game/data/ships'
import { REPEATABLE_EFFECTS, TECH_EFFECTS, TECH_LEVEL_EFFECTS } from '../../game/data/techs'
import type { TechId } from '../../game/types'

const percent = (multiplier: number) => Math.round((multiplier - 1) * 100)
const share = (value: number) => Math.round(value * 100)
const L = TECH_LEVEL_EFFECTS
/** A level's gain over the one before. */
const step = (values: readonly number[], level: number) => Math.round((values[level - 1] - values[level - 2]) * 100) / 100

export const TECH_EFFECT_PARAMS: Record<TechId, Record<string, number>> = {
  efficientMining: { value: TECH_EFFECTS.mineBonus },
  orbitalTrade: { value: TECH_EFFECTS.tradeBonus },
  arcologyDesign: { value: TECH_EFFECTS.domeBonus },
  automatedLabs: {},
  hardenedHulls: { value: percent(TECH_EFFECTS.hullMultiplier) },
  targetingComputers: { value: percent(TECH_EFFECTS.attackMultiplier) },
  defenseTurrets: { max: TURRET.corners },
  planetaryShields: { value: percent(TECH_EFFECTS.defenseMultiplier) },
  compositeArmor: { value: percent(TECH_EFFECTS.armorMultiplier) },
  plasmaWeapons: { value: percent(TECH_EFFECTS.plasmaMultiplier) },
  fieldRepairs: { value: Math.round(TECH_EFFECTS.fieldRepairRate * 100) },
  destroyerDesign: {},
  cruiserDesign: {},
  orbitalPlatforms: { max: BASES_PER_PLANET },
  siegeMonitors: {},
  fleetLogistics: { value: -percent(TECH_EFFECTS.shipUpkeepMultiplier) },
  battleshipDesign: {},
  improvedDrives: { value: percent(TECH_EFFECTS.speedMultiplier) },
  gravTanks: { speed: GRAV.speed, share: Math.round(GRAV.troopsShare * 100) },
  tankPlating: { value: percent(TECH_EFFECTS.groundHpMultiplier), troops: percent(TECH_EFFECTS.groundTroopsMultiplier) },
  heavyCannons: { value: percent(TECH_EFFECTS.groundDamageMultiplier), troops: percent(TECH_EFFECTS.groundTroopsMultiplier) },
  fireControl: { value: percent(TECH_EFFECTS.groundRangeMultiplier) },
  longRangeSensors: { value: TECH_EFFECTS.sensorBonus },
  frontierMedicine: { value: TECH_EFFECTS.colonyStartPopulation, growth: Math.round(TECH_EFFECTS.growthBonus * 100) },
  xenoterraforming: { value: Math.round(TECH_EFFECTS.habitabilityBonus * 100) },
  suicideBomber: { limit: SHIP_LIMITS.suicideBomber! },
  planetaryLaser: { limit: SHIP_LIMITS.planetCracker! },
  atomicBomb: { value: ATOMIC_BOMBS },
  freePorts: { chance: TECH_EFFECTS.merchantChance, discount: -percent(TECH_EFFECTS.merchantShipPrice) },
  grandEmbassy: { value: TECH_EFFECTS.embassyAttitude },
  spawningPools: { value: -percent(TECH_EFFECTS.transportPrice) },
  bioShips: { value: Math.round(TECH_EFFECTS.bioRepairRate * 100) },
  resonantLattice: { value: percent(TECH_EFFECTS.batteryMultiplier) },
  crystalHulls: { value: percent(TECH_EFFECTS.crystalHullMultiplier), repair: TECH_EFFECTS.crystalRepairMultiplier },
  tidalArchives: { value: Math.round(TECH_EFFECTS.archiveShare * 100) },
  oceanSeeding: { value: Math.round(TECH_EFFECTS.seedingBonus * 100) },
  reclamation: { value: Math.round(TECH_EFFECTS.reclaimShare * 100) },
  remnantProtocols: {},
  efficientMining2: { value: step(L.mineBonus, 2) },
  efficientMining3: { value: step(L.mineBonus, 3) },
  orbitalTrade2: { value: step(L.tradeBonus, 2) },
  orbitalTrade3: { value: step(L.tradeBonus, 3) },
  arcologyDesign2: { value: step(L.domeBonus, 2) },
  targetingComputers2: { value: percent(L.attackMultiplier[1]), before: percent(L.attackMultiplier[0]) },
  targetingComputers3: { value: percent(L.attackMultiplier[2]), before: percent(L.attackMultiplier[1]) },
  planetaryShields2: { value: percent(L.defenseMultiplier[1]), before: percent(L.defenseMultiplier[0]) },
  planetaryShields3: { value: percent(L.defenseMultiplier[2]), before: percent(L.defenseMultiplier[1]) },
  fieldRepairs2: { value: share(L.fieldRepairRate[1]), before: share(L.fieldRepairRate[0]) },
  fleetLogistics2: { value: -percent(L.shipUpkeepMultiplier[1]), before: -percent(L.shipUpkeepMultiplier[0]) },
  orbitalPlatforms2: { value: percent(L.baseMultiplier[1]), before: percent(L.baseMultiplier[0]) },
  orbitalPlatforms3: { value: percent(L.baseMultiplier[2]), before: percent(L.baseMultiplier[1]) },
  fleetLogistics3: { value: -percent(L.shipUpkeepMultiplier[2]), before: -percent(L.shipUpkeepMultiplier[1]) },
  improvedDrives2: { value: percent(L.speedMultiplier[1]), before: percent(L.speedMultiplier[0]) },
  improvedDrives3: { value: percent(L.speedMultiplier[2]), before: percent(L.speedMultiplier[1]) },
  longRangeSensors2: { value: step(L.sensorBonus, 2) },
  xenoterraforming2: { value: share(TECH_EFFECTS.habitabilityBonus) },
  xenoterraforming3: { value: share(TECH_EFFECTS.habitabilityBonus) },
  industrialOptimisation: { value: share(REPEATABLE_EFFECTS.output) },
  weaponCalibration: { value: share(REPEATABLE_EFFECTS.attack) },
  hullRefinement: { value: share(REPEATABLE_EFFECTS.hull) },
  geneticAdaptation: { value: share(REPEATABLE_EFFECTS.housing) },
}

/** The same for each megaproject (`megaprojectEffect.<id>`). */
export const MEGAPROJECT_EFFECT_PARAMS: Record<MegaprojectId, Record<string, number>> = {
  aegis: { value: MEGAPROJECT_EFFECTS.defenseMultiplier },
  deepSpaceArray: {},
  orbitalLances: {},
  cryptocurrency: { credits: 1 / ALLOYS_PER_CREDIT },
  lightspeed: { value: MEGAPROJECT_EFFECTS.travelMultiplier },
}
