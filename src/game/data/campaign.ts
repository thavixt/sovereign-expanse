// Numbers of the campaign's missions (campaign/missions.ts), by difficulty where it matters.
import type { Difficulty, ShipType, TechId } from '../types'
import { SECESSION_DAYS } from './unrest'

/** First Blood: the sentinels guarding the way out. */
export const FIRST_BLOOD_SENTINELS: Record<Difficulty, ShipType[]> = {
  easy: ['frigate', 'frigate'],
  normal: ['frigate', 'frigate', 'frigate'],
  hard: ['frigate', 'frigate', 'frigate', 'frigate'],
}

/** The Cage: the control world's guard (the Warden's Frigates in orbit, repaired by its Shipyard) and its Defense Batteries. */
export const CAGE_WARDEN: Record<Difficulty, { frigates: number; batteries: number }> = {
  easy: { frigates: 2, batteries: 1 },
  normal: { frigates: 3, batteries: 2 },
  hard: { frigates: 4, batteries: 2 },
}
/**
 * The Cage: Troop Transports the goal asks for. The control world starts full (at its cap, 21 on its
 * map), so its people stay as they are: with its batteries (4 troops each, up to 2), 29 defenders, which four Brood
 * transports (32 troops) outnumber.
 */
export const CAGE_TRANSPORTS = 4
/** The Cage: what the player starts with. */
export const CAGE_START = { credits: 300, alloys: 250, frigates: 6 } as const

/** Over the Wall: the Tidebound outpost's two guard fleets (on the way in, and at the outpost), and its batteries. */
export const OVER_THE_WALL_GUARD: Record<Difficulty, { gate: number; outpost: number; batteries: number }> = {
  easy: { gate: 2, outpost: 2, batteries: 1 },
  normal: { gate: 3, outpost: 3, batteries: 2 },
  hard: { gate: 4, outpost: 4, batteries: 2 },
}
/** Over the Wall: what the player starts with; the Frigates are split between the homeworld and the forward colony. */
export const OVER_THE_WALL_START = { credits: 450, alloys: 400, frigatesHome: 3, frigatesForward: 3 } as const

/** Low Tide: what the Tidebound have left after the Brood's raid, and how built up each colony must be again. */
// Missions with research goals start with what that research costs (data/techs.ts → RESEARCH_PRICE) on top.
export const LOW_TIDE = { credits: 500, alloys: 250, population: 2, rebuilt: 4 } as const

/** Pages in the Deep: what the player starts with, and the day the Brood return (three technologies by then). */
export const PAGES_IN_THE_DEEP = { credits: 700, alloys: 500, deadline: 140 } as const

/** Strangers: what the player starts with, and the day the peace with the Lithari must last to. */
export const STRANGERS = {
  credits: 400,
  alloys: 300,
  techs: ['hardenedHulls', 'destroyerDesign'] as TechId[],
  frigates: 4,
  destroyers: 2,
  peaceUntil: 150,
} as const

/** Stolen Pages: the network strength to reach, how many times caught loses it, the truce with the Brood, what they know, and what the player starts with. */
export const STOLEN_PAGES = {
  strength: 40,
  caught: 2,
  truceDays: 250,
  broodTechs: ['efficientMining', 'orbitalTrade', 'hardenedHulls', 'targetingComputers', 'improvedDrives'] as TechId[],
  credits: 600,
  alloys: 300,
} as const

/** What the Water Kept: the raiders on the escort's way (Frigates in each of two fleets), the truce with the Lithari, and what the player starts with. */
export const WATER_KEPT = {
  raiders: { easy: 2, normal: 3, hard: 4 } as Record<Difficulty, number>,
  truceDays: 300,
  credits: 450,
  alloys: 350,
  techs: ['tidalArchives', 'hardenedHulls', 'destroyerDesign', 'improvedDrives'] as TechId[],
  frigates: 4,
  destroyers: 3,
} as const

/** Deep Roots: the raider waves (the day each comes, its Frigates by difficulty) and what the player starts with. */
export const DEEP_ROOTS = {
  waves: [
    { day: 60, frigates: { easy: 2, normal: 3, hard: 4 } as Record<Difficulty, number> },
    { day: 120, frigates: { easy: 3, normal: 5, hard: 6 } as Record<Difficulty, number> },
  ],
  credits: 400,
  alloys: 350,
  frigates: 4,
} as const

/** Slow Fire: what the player starts with, and the Brood's head start in Frigates by difficulty. */
export const SLOW_FIRE = {
  credits: 500,
  alloys: 450,
  techs: ['hardenedHulls', 'destroyerDesign', 'targetingComputers'] as TechId[],
  frigates: 4,
  destroyers: 2,
  broodFrigates: { easy: 2, normal: 4, hard: 6 } as Record<Difficulty, number>,
} as const

/**
 * The Long Siege: the besiegers (Frigates by difficulty), the day the siege must be broken by (when the
 * world's unrest reaches SECESSION_DAYS and it may break away), and what the player starts with.
 */
export const LONG_SIEGE = {
  deadline: SECESSION_DAYS,
  besiegers: { easy: 4, normal: 6, hard: 8 } as Record<Difficulty, number>,
  credits: 500,
  alloys: 450,
  techs: ['hardenedHulls', 'destroyerDesign', 'cruiserDesign'] as TechId[],
  frigates: 4,
  destroyers: 2,
} as const

/** Ruins: the ruin sites, how many the player must find, the scripted events (by day), the truce with the Concord, and the start. */
export const RUINS = {
  sites: 4,
  needed: 3,
  events: { ancientRuins: 3, derelictShip: 10, merchant: 18 } as const,
  truceDays: 300,
  credits: 350,
  alloys: 250,
} as const

/** The Last to Fall: the Choir's assaults (by day, their ships by difficulty), the days of the Witness's memories, and the start. */
export const LAST_TO_FALL = {
  waves: [
    { day: 30, ships: { easy: ['frigate', 'frigate', 'frigate'], normal: ['frigate', 'frigate', 'frigate', 'frigate'], hard: ['frigate', 'frigate', 'frigate', 'frigate', 'frigate', 'destroyer'] } as Record<Difficulty, ShipType[]> },
    { day: 80, ships: { easy: ['frigate', 'frigate', 'frigate', 'frigate'], normal: ['frigate', 'frigate', 'frigate', 'frigate', 'destroyer', 'destroyer'], hard: ['frigate', 'frigate', 'frigate', 'frigate', 'destroyer', 'destroyer', 'destroyer', 'destroyer'] } as Record<Difficulty, ShipType[]> },
    { day: 130, ships: { easy: ['frigate', 'frigate', 'frigate', 'destroyer', 'destroyer'], normal: ['destroyer', 'destroyer', 'destroyer', 'destroyer', 'cruiser', 'cruiser'], hard: ['destroyer', 'destroyer', 'destroyer', 'destroyer', 'destroyer', 'cruiser', 'cruiser', 'cruiser'] } as Record<Difficulty, ShipType[]> },
    { day: 180, ships: { easy: ['frigate', 'frigate', 'frigate', 'frigate', 'destroyer', 'destroyer', 'cruiser'], normal: ['destroyer', 'destroyer', 'destroyer', 'destroyer', 'cruiser', 'cruiser', 'cruiser', 'cruiser'], hard: ['destroyer', 'destroyer', 'destroyer', 'destroyer', 'destroyer', 'destroyer', 'cruiser', 'cruiser', 'cruiser', 'cruiser', 'cruiser'] } as Record<Difficulty, ShipType[]> },
  ],
  memories: [25, 75, 125, 175],
  credits: 600,
  alloys: 600,
  techs: ['hardenedHulls', 'destroyerDesign', 'cruiserDesign', 'targetingComputers', 'resonantLattice'] as TechId[],
  fleet: { frigate: 4, destroyer: 3, cruiser: 2 },
} as const

/** Deep Roots, The Last to Fall: how long a colony may stay besieged before the mission is lost (slow Lithari fleets need time to come). */
export const SIEGE_GRACE_DAYS = 10

/** Waking: the minds awake at the start, the population to reach, and the start. */
export const WAKING = { start: 2, population: 30, credits: 700, alloys: 550 } as const

/** Voices in the Dark: the Silent Halls' colonies, the minds in each, what each vault holds, and the start. */
export const VOICES = {
  halls: 3,
  minds: 3,
  vault: { credits: 2000, alloys: 2000 },
  credits: 500,
  alloys: 400,
  techs: ['reclamation', 'hardenedHulls', 'planetaryShields', 'targetingComputers'] as TechId[],
  frigates: 4,
} as const

/** The Loyal: what the player starts with (superweapon techs up to the Atomic Bomb's), and the Loyal's fleet by difficulty. */
export const THE_LOYAL = {
  credits: 2400,
  alloys: 2300,
  techs: ['reclamation', 'hardenedHulls', 'targetingComputers', 'destroyerDesign', 'cruiserDesign', 'suicideBomber', 'planetaryLaser'] as TechId[],
  fleet: { frigate: 6, destroyer: 4, cruiser: 2 },
  loyalFrigates: { easy: 4, normal: 6, hard: 9 } as Record<Difficulty, number>,
} as const

/** The Ledger of the Dead: the Loyal's site (its share done, the labs and people working it, its guns and guard by difficulty) and the start. */
export const LEDGER = {
  loyalStart: 0.5,
  loyalLabs: 5,
  loyalPopulation: 12,
  batteries: { easy: 1, normal: 2, hard: 3 } as Record<Difficulty, number>,
  guard: { easy: 3, normal: 5, hard: 7 } as Record<Difficulty, number>,
  credits: 700,
  alloys: 700,
  techs: ['reclamation', 'hardenedHulls', 'targetingComputers', 'destroyerDesign', 'cruiserDesign'] as TechId[],
  fleet: { frigate: 4, destroyer: 4, cruiser: 3, troopTransport: 3 },
} as const

/** Refusal: how far the relay is, its two guards and the waves it sends (by difficulty, and their days), the deadline, and the start. */
export const REFUSAL = {
  distance: 4,
  guard: { easy: ['frigate', 'frigate', 'frigate', 'destroyer'], normal: ['frigate', 'frigate', 'frigate', 'destroyer', 'destroyer', 'cruiser'], hard: ['frigate', 'frigate', 'frigate', 'frigate', 'destroyer', 'destroyer', 'destroyer', 'cruiser', 'cruiser'] } as Record<Difficulty, ShipType[]>,
  waves: [60, 120, 180],
  waveShips: { easy: ['frigate', 'frigate', 'frigate'], normal: ['frigate', 'frigate', 'frigate', 'destroyer', 'destroyer'], hard: ['frigate', 'frigate', 'frigate', 'frigate', 'destroyer', 'destroyer', 'destroyer'] } as Record<Difficulty, ShipType[]>,
  deadline: 240,
  credits: 800,
  alloys: 800,
  techs: ['reclamation', 'hardenedHulls', 'targetingComputers', 'destroyerDesign', 'cruiserDesign', 'suicideBomber', 'planetaryLaser'] as TechId[],
  fleet: { frigate: 5, destroyer: 4, cruiser: 3 },
} as const

/** Silver Tongues: what the player starts with (enough to be generous). */
export const SILVER_TONGUES = { credits: 950, alloys: 550 } as const

/** No Shots Fired: the attitude to win from the Brood (warm: the embassy alone makes them friendly), their swarm on the border by difficulty, and the start. */
export const NO_SHOTS = {
  warm: 40,
  swarm: { easy: 6, normal: 9, hard: 12 } as Record<Difficulty, number>,
  credits: 2100,
  alloys: 1500,
  techs: ['freePorts'] as TechId[],
} as const

/** The Envoys: how long the Concord's mediation takes, the Choirhall's first machines (days, and their ships by difficulty), and the start. */
export const ENVOYS = {
  talkDays: 30,
  machines: [50, 110],
  machineShips: { easy: ['frigate', 'frigate', 'frigate'], normal: ['frigate', 'frigate', 'frigate', 'destroyer', 'destroyer'], hard: ['frigate', 'frigate', 'frigate', 'frigate', 'destroyer', 'destroyer', 'destroyer'] } as Record<Difficulty, ShipType[]>,
  credits: 800,
  alloys: 400,
  techs: ['freePorts', 'hardenedHulls', 'destroyerDesign'] as TechId[],
  frigates: 4,
  destroyers: 2,
} as const

/** The Gathering Storm: the machines' waves (days, ships by difficulty), the allies' truce, the purse for the Array, and the start. */
export const STORM = {
  waves: [40, 80, 120, 160],
  waveShips: { easy: ['frigate', 'frigate', 'frigate', 'destroyer'], normal: ['frigate', 'frigate', 'frigate', 'destroyer', 'destroyer', 'cruiser'], hard: ['frigate', 'frigate', 'frigate', 'frigate', 'destroyer', 'destroyer', 'cruiser', 'cruiser'] } as Record<Difficulty, ShipType[]>,
  truceDays: 400,
  credits: 11000,
  alloys: 10500,
  techs: ['freePorts', 'longRangeSensors', 'hardenedHulls', 'targetingComputers', 'destroyerDesign', 'cruiserDesign'] as TechId[],
  fleet: { frigate: 5, destroyer: 4, cruiser: 2 },
} as const

/**
 * The Quieting (the finale): the day the tide must be held to, the machines' waves (every so many days,
 * growing up to these ships by difficulty), the allies' truce, the Choirhall's batteries and the Cantor's
 * Throne (by difficulty), and the Concord's start (the treasury for the Lance).
 */
export const QUIETING = {
  tideUntil: 150,
  waveEvery: 30,
  waveShips: {
    easy: ['frigate', 'frigate', 'frigate', 'destroyer', 'destroyer', 'cruiser', 'cruiser'],
    normal: ['frigate', 'frigate', 'frigate', 'destroyer', 'destroyer', 'destroyer', 'cruiser', 'cruiser', 'cruiser', 'battleship'],
    hard: ['frigate', 'frigate', 'frigate', 'frigate', 'destroyer', 'destroyer', 'destroyer', 'destroyer', 'cruiser', 'cruiser', 'cruiser', 'cruiser', 'battleship', 'battleship'],
  } as Record<Difficulty, ShipType[]>,
  truceDays: 1000,
  batteries: 6,
  throne: {
    easy: ['battleship', 'battleship', 'cruiser', 'cruiser', 'cruiser'],
    normal: ['battleship', 'battleship', 'battleship', 'cruiser', 'cruiser', 'cruiser', 'cruiser', 'cruiser'],
    hard: ['battleship', 'battleship', 'battleship', 'battleship', 'cruiser', 'cruiser', 'cruiser', 'cruiser', 'cruiser', 'cruiser', 'cruiser'],
  } as Record<Difficulty, ShipType[]>,
  credits: 21000,
  alloys: 21000,
  techs: [
    'freePorts', 'hardenedHulls', 'targetingComputers', 'planetaryShields', 'compositeArmor', 'plasmaWeapons',
    'destroyerDesign', 'cruiserDesign', 'orbitalPlatforms', 'siegeMonitors', 'fleetLogistics', 'battleshipDesign',
  ] as TechId[],
  fleet: { frigate: 6, destroyer: 6, cruiser: 4, battleship: 2, troopTransport: 4 },
} as const
