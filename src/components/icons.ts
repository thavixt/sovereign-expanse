// Icons only: every name comes from the dictionary.
import type { SpeciesId } from '../game/data/species'
import type { BuildingType, ShipType, TechId, Terrain } from '../game/types'

/** Buildings, and the defense turret (queued like one). */
export const BUILDING_ICON: Record<BuildingType | 'turret', string> = {
  habitatDome: '🏠',
  mine: '⛏️',
  tradeHub: '💱',
  researchLab: '🔬',
  shipyard: '🚀',
  defenseBattery: '🛡️',
  turret: '🗼',
}

export const SHIP_ICON: Record<ShipType, string> = {
  scout: '🛰️',
  colonyShip: '🌱',
  frigate: '⚔️',
  destroyer: '🗡️',
  cruiser: '🛡️',
  monitor: '🎯',
  battleship: '⚓',
  troopTransport: '🪖',
  gravTransport: '🛸',
  suicideBomber: '💣',
  planetCracker: '🔱',
  spaceBase: '🛸',
}

export const TERRAIN_CLASS: Record<Terrain, string> = {
  plain: 'bg-emerald-900/60 border-emerald-700/50',
  ore: 'bg-amber-900/60 border-amber-600/60',
  rough: 'bg-stone-800/80 border-stone-600/40 bg-[repeating-linear-gradient(45deg,transparent_0_6px,rgb(0_0_0/0.25)_6px_9px)]',
}

/** Each species' symbol, shown before its name. */
export const SPECIES_ICON: Record<SpeciesId, string> = {
  concord: '⚖️',
  brood: '🪲',
  lithari: '💎',
  tidebound: '🌊',
  choir: '📡',
}

/** Each technology's symbol, on its node in the research tree. */
export const TECH_ICON: Record<TechId, string> = {
  efficientMining: '⛏️',
  orbitalTrade: '💱',
  arcologyDesign: '🏙️',
  automatedLabs: '🤖',
  hardenedHulls: '🧱',
  defenseTurrets: '🗼',
  targetingComputers: '🎯',
  planetaryShields: '🛡️',
  compositeArmor: '🦾',
  plasmaWeapons: '🔥',
  fieldRepairs: '🔧',
  destroyerDesign: '🗡️',
  cruiserDesign: '🚢',
  orbitalPlatforms: '🛸',
  siegeMonitors: '🏰',
  fleetLogistics: '📦',
  battleshipDesign: '⚓',
  gravTanks: '🛸',
  tankPlating: '🪨',
  heavyCannons: '💥',
  fireControl: '🔭',
  improvedDrives: '🚀',
  longRangeSensors: '📡',
  frontierMedicine: '💊',
  xenoterraforming: '🌍',
  suicideBomber: '💣',
  planetaryLaser: '🔱',
  atomicBomb: '☢️',
  freePorts: '⛵',
  grandEmbassy: '🏛️',
  spawningPools: '🥚',
  bioShips: '🧬',
  resonantLattice: '🔷',
  crystalHulls: '💠',
  tidalArchives: '📚',
  oceanSeeding: '🌊',
  reclamation: '♻️',
  remnantProtocols: '👻',
  // Upgrades share their base tech's icon; each repeatable has its own.
  efficientMining2: '⛏️',
  efficientMining3: '⛏️',
  orbitalTrade2: '💱',
  orbitalTrade3: '💱',
  arcologyDesign2: '🏙️',
  targetingComputers2: '🎯',
  targetingComputers3: '🎯',
  planetaryShields2: '🛡️',
  planetaryShields3: '🛡️',
  fieldRepairs2: '🔧',
  fleetLogistics2: '📦',
  fleetLogistics3: '📦',
  orbitalPlatforms2: '🛸',
  orbitalPlatforms3: '🛸',
  improvedDrives2: '🚀',
  improvedDrives3: '🚀',
  longRangeSensors2: '📡',
  xenoterraforming2: '🌍',
  xenoterraforming3: '🌍',
  industrialOptimisation: '🏭',
  weaponCalibration: '🔭',
  hullRefinement: '🛠️',
  geneticAdaptation: '🧪',
}

export const CREDITS_ICON = '🪙'
export const ALLOYS_ICON = '🔩'
export const RESEARCH_ICON = '🧬'
export const MEGAPROJECT_ICON = '◈'
