import type { Difficulty, ShipType, TechId } from '../types'

/** Each AI empire makes its decisions every this many game days (each on its own day of the cycle). */
export const AI_TURN_DAYS = 5

/** Credits an AI keeps in hand: it doesn't start anything that would leave it with less. */
export const AI_CREDIT_RESERVE = 25
/** Alloys an AI keeps in hand. */
export const AI_ALLOY_RESERVE = 10
/**
 * What it keeps in hand after paying for research, so a new tech doesn't stop it settling and
 * building (research is paid upfront; RESEARCH_PRICE in data/techs.ts).
 */
export const AI_RESEARCH_RESERVE = { credits: 150, alloys: 80 }
/** It wants this many credits for each alloy (stock and income): below, it builds Trade Hubs rather than Mines. */
export const AI_ALLOYS_PER_CREDIT = 0.8
/** Below this many credits a day it builds Trade Hubs first and no more warships. */
export const AI_MIN_INCOME = 1.5

/** Scouts it keeps while there is uncharted space. */
export const AI_SCOUTS = 2
/** Ships each Shipyard keeps queued. */
export const AI_SHIP_QUEUE = 2
/** …or this many with AI_RUSH_CREDITS in hand (more to rush). */
export const AI_SHIP_QUEUE_RICH = 4
/** Space bases it keeps at a colony with a Shipyard: one at the capital once rich (AI_RUSH_CREDITS), more where an enemy is near. */
export const AI_BASES = { capital: 1, threatened: 2 } as const
/** Shipyards it builds at most (the homeworld has one from the start). */
export const AI_SHIPYARDS = 2
/** …or this many with AI_RUSH_CREDITS in hand. */
export const AI_SHIPYARDS_RICH = 4
/** It stops founding colonies at this many. */
export const AI_MAX_COLONIES = 8
/** Defense Batteries it builds at a colony with an enemy nearby. */
export const AI_BATTERIES_WHEN_THREATENED = 2
/**
 * Defense turrets at a threatened colony (after its Fortresses), one a turn: up to AI_TURRETS_PER_BUILDING on a building,
 * and in all AI_TURRETS_PER_BUILDING_SHARE times the colony's buildings (12 buildings: 12), on the buildings nearest the
 * surface's left and right edges (where tanks land).
 */
export const AI_TURRETS_PER_BUILDING = 2
export const AI_TURRETS_PER_BUILDING_SHARE = 1
/** Enemy fleets seen within this many lanes of a colony count as a threat to it. */
export const AI_THREAT_RANGE = 2
/** Sightings of enemy fleets are forgotten after this many days. */
export const AI_THREAT_MEMORY_DAYS = 30

/** How bold each difficulty is. */
export const AI_AGGRESSION: Record<
  Difficulty,
  {
    /** It attacks only with at least this × the target's estimated strength. */
    attackRatio: number
    /** Warships it keeps at most (plus `warshipsPerColony` per colony). */
    warships: number
    warshipsPerColony: number
    /** Warships it needs before it attacks at all. */
    minAttackShips: number
    /** No attacks before this game day. */
    firstAttackDay: number
  }
> = {
  easy: { attackRatio: 2, warships: 4, warshipsPerColony: 1, minAttackShips: 4, firstAttackDay: 150 },
  normal: { attackRatio: 1.5, warships: 6, warshipsPerColony: 2, minAttackShips: 4, firstAttackDay: 90 },
  hard: { attackRatio: 1.2, warships: 8, warshipsPerColony: 3, minAttackShips: 3, firstAttackDay: 50 },
}

/**
 * A rich AI grows bolder: as its credits approach AI_BOLD_CREDITS, the strength it needs to
 * attack falls from its difficulty's `attackRatio` to AI_MIN_ATTACK_RATIO. Credits pile up
 * when the war stands still, so this breaks stalemates between equal rivals.
 */
export const AI_BOLD_CREDITS = 3000
export const AI_MIN_ATTACK_RATIO = 0.9
/** One more warship over its cap for every this many credits in hand (as long as it can pay their upkeep). */
export const AI_CREDITS_PER_EXTRA_WARSHIP = 750
/**
 * Rush buying: with at least this many credits, it rushes the heads of its queues (ships
 * first), as long as it keeps AI_RUSH_RESERVE. Spends the treasury of a long game on its wars.
 */
export const AI_RUSH_CREDITS = 800
export const AI_RUSH_RESERVE = 400
/**
 * Developing colonies (development.ts): it buys a level when this many credits are left after paying,
 * one a day. As much as AI_BOLD_CREDITS, so spending a treasury on it doesn't make the AI timid.
 */
export const AI_DEVELOP_RESERVE = 3000
/**
 * Tax rates (taxes.ts): festivals at every colony from `festivalsOn` credits (above AI_DEVELOP_RESERVE, so developing
 * comes first), kept until below `festivalsOff`; high taxes below `highBelow` while the day's credits are negative,
 * kept until `highUntil`. A colony in unrest gets festivals while AI_RUSH_RESERVE is in hand, else low taxes.
 */
export const AI_TAXES = { festivalsOn: 5000, festivalsOff: 2500, highBelow: 100, highUntil: 400 } as const

/** Bankrupt, it disbands ships until it makes enough to pay off its debt in this many days. */
export const AI_DEBT_DAYS = 60

/** Merchants: it buys alloys below this many, sells them above `high`; ships only keeping AI_RUSH_RESERVE. */
export const AI_MERCHANT_ALLOYS = { low: 100, high: 600 } as const

/** A fleet goes back to break a siege of one of its colonies when at least this × the besieging force. */
export const AI_SIEGE_BREAK_RATIO = 0.8
/** A fleet on the attack turns back when it is weaker than this × the enemy force where it is. */
export const AI_RETREAT_RATIO = 0.7

/**
 * Research order: the first one it can research is chosen. Every species' own techs are listed (each
 * empire can research only its own pair): the early ones soon, the late ones mid-game.
 */
export const AI_RESEARCH_ORDER: readonly TechId[] = [
  'efficientMining',
  'hardenedHulls',
  'improvedDrives',
  'freePorts',
  'spawningPools',
  'resonantLattice',
  'tidalArchives',
  'reclamation',
  'orbitalTrade',
  'targetingComputers',
  'destroyerDesign',
  'longRangeSensors',
  'cruiserDesign',
  'arcologyDesign',
  'frontierMedicine',
  'planetaryShields',
  'compositeArmor',
  'defenseTurrets',
  // The tank upgrades follow Grav Tanks (it builds no Grav Transports, but its tanks gain).
  'gravTanks',
  'tankPlating',
  'heavyCannons',
  'fireControl',
  'grandEmbassy',
  'bioShips',
  'crystalHulls',
  'oceanSeeding',
  'remnantProtocols',
  'automatedLabs',
  'fleetLogistics',
  'orbitalPlatforms',
  'plasmaWeapons',
  'xenoterraforming',
  'battleshipDesign',
  'siegeMonitors',
  'fieldRepairs',
  // Upgrades (docs/RESEARCH.md), once their branch is done; then the cheapest repeatable (planResearch).
  'efficientMining2',
  'orbitalTrade2',
  'targetingComputers2',
  'improvedDrives2',
  'planetaryShields2',
  'fleetLogistics2',
  'orbitalPlatforms2',
  'arcologyDesign2',
  'longRangeSensors2',
  'xenoterraforming2',
  'efficientMining3',
  'orbitalTrade3',
  'targetingComputers3',
  'fieldRepairs2',
  'planetaryShields3',
  'orbitalPlatforms3',
  'fleetLogistics3',
  'improvedDrives3',
  'xenoterraforming3',
]

/**
 * The fleet it aims for, as shares by warship type (among the ones it can build): it builds
 * whichever type is furthest below its share, so its fleets mix escorts, line ships and siege ships.
 */
export const AI_WARSHIP_MIX: Partial<Record<ShipType, number>> = { frigate: 2, destroyer: 2, cruiser: 3, monitor: 1, battleship: 2 }
