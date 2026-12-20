import type { Difficulty } from '../types'

/** Credits per unit of population per day. */
export const TAX_PER_POP = 0.2
/** Daily population growth: this share of the current value… */
export const GROWTH_RATE = 0.02
/** …but at least this much. Over the cap, population shrinks by the same amount. */
export const MIN_GROWTH = 0.05
/** Population of a newly founded colony. */
export const COLONY_START_POPULATION = 1
/** AI production multiplier by difficulty. */
export const AI_PRODUCTION: Record<Difficulty, number> = { easy: 0.75, normal: 1, hard: 1.25 }
/** The event log keeps this many entries (all empires together). */
export const LOG_LIMIT = 200

/**
 * Colonies that build on their own (Colony.buildMode): they leave the empire at least this many
 * credits and alloys, and in defense mode put up this many Defense Batteries first.
 */
export const AUTO_BUILD = { reserveCredits: 150, reserveAlloys: 50, defenseBatteries: 4 } as const
/**
 * Developing a colony (development.ts): up to `maxLevel` levels, the next costing `baseCost` × 2^level
 * credits (500, 1,000, 2,000, 4,000, 8,000: 15,500 in all), each adding `moralePerLevel` morale and
 * `defensePerLevel` maximum defense. Where a long game's treasury goes once there is nothing left to
 * build: stability (it offsets the sprawl of a big empire) rather than income, which would only pile
 * up more credits (a version adding 10% output a level raised treasuries in AI games).
 */
export const DEVELOPMENT = { maxLevel: 5, baseCost: 500, moralePerLevel: 2, defensePerLevel: 5 } as const
/**
 * Administration: every colony beyond the first `freeColonies` costs credits a day, and more
 * the bigger the empire: `perExcessSquared` × (colonies − freeColonies)². Big empires pay for
 * their size, so a large treasury keeps having a use.
 */
export const ADMINISTRATION = { freeColonies: 5, perExcessSquared: 0.3 } as const
/**
 * Rush buying: the item at the head of a queue is finished at the next daily update for
 * credits: RUSH_COST_FACTOR × (its credits + alloys) × the share of its days still left.
 */
export const RUSH_COST_FACTOR = 2
/** For an empire that pays in alloys only (money.ts): what one credit is worth. */
export const ALLOYS_PER_CREDIT = 0.5
