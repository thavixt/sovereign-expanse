// Parameters for each tech's effect text (`techEffect.<id>`), from the game's numbers.
import { ALLOYS_PER_CREDIT } from '../../game/data/economy'
import { MEGAPROJECT_EFFECTS, type MegaprojectId } from '../../game/data/megaprojects'
import { ATOMIC_BOMBS, SHIP_LIMITS } from '../../game/data/ships'
import { TECH_EFFECTS } from '../../game/data/techs'
import type { TechId } from '../../game/types'

const percent = (multiplier: number) => Math.round((multiplier - 1) * 100)

export const TECH_EFFECT_PARAMS: Record<TechId, Record<string, number>> = {
  efficientMining: { value: TECH_EFFECTS.mineBonus },
  orbitalTrade: { value: TECH_EFFECTS.tradeBonus },
  arcologyDesign: { value: TECH_EFFECTS.domeBonus },
  automatedLabs: {},
  hardenedHulls: { value: percent(TECH_EFFECTS.hullMultiplier) },
  targetingComputers: { value: percent(TECH_EFFECTS.attackMultiplier) },
  planetaryShields: { value: percent(TECH_EFFECTS.defenseMultiplier) },
  compositeArmor: { value: percent(TECH_EFFECTS.armorMultiplier) },
  plasmaWeapons: { value: percent(TECH_EFFECTS.plasmaMultiplier) },
  fieldRepairs: { value: Math.round(TECH_EFFECTS.fieldRepairRate * 100) },
  destroyerDesign: {},
  cruiserDesign: {},
  siegeMonitors: {},
  fleetLogistics: { value: -percent(TECH_EFFECTS.shipUpkeepMultiplier) },
  battleshipDesign: {},
  improvedDrives: { value: percent(TECH_EFFECTS.speedMultiplier) },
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
}

/** The same for each megaproject (`megaprojectEffect.<id>`). */
export const MEGAPROJECT_EFFECT_PARAMS: Record<MegaprojectId, Record<string, number>> = {
  aegis: { value: MEGAPROJECT_EFFECTS.defenseMultiplier },
  deepSpaceArray: {},
  orbitalLances: {},
  cryptocurrency: { credits: 1 / ALLOYS_PER_CREDIT },
  lightspeed: { value: MEGAPROJECT_EFFECTS.travelMultiplier },
}
