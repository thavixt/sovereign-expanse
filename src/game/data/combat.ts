// Combat, siege and invasion numbers.

/** Planetary defense of every colony, before Defense Batteries. */
export const BASE_DEFENSE = 10
/** Defense a colony regains per day while no enemy fleet is in its system. */
export const DEFENSE_REGEN = 5
/** A colony with defense left shoots back with this × its current defense per day. */
export const PLANET_ATTACK_PER_DEFENSE = 0.2
/** Each side's daily damage varies by ±this share. */
export const DAMAGE_SPREAD = 0.2
/** Share of max hull repaired per day in a system with one of your Shipyards. */
export const REPAIR_RATE = 0.1
/** Troops landed by each Troop Transport (the transports are used up). */
export const TROOPS_PER_TRANSPORT = 5
/**
 * Anti-gravity tanks (the Grav Transport): each lands `troopsShare` of a Troop Transport's troops (its species' own
 * number); in a 2D ground battle its tank is `speed` × a tank's on open ground, never slowed by rough ground nor steered round
 * buildings, with `toughness` × a tank's hit points.
 */
// speed was 1.3: with the tank upgrades, too strong. Its edge is the terrain: at a tank's speed it still crosses rough
// ground twice as fast, and never goes round a building.
export const GRAV = { troopsShare: 0.8, speed: 1, toughness: 0.7 } as const
/** Defending troops per unit of population. */
export const DEFENDERS_PER_POP = 1
/** Share of population a captured colony keeps. */
export const CAPTURED_POPULATION_SHARE = 0.5
/** A failed invasion still kills this much population per landed troop (never below MIN_POPULATION_AFTER_INVASION). */
export const POPULATION_LOSS_PER_TROOP = 1
export const MIN_POPULATION_AFTER_INVASION = 1
/**
 * A staffed Defense Battery fights an invasion as this many defending troops (×1.5 with Resonant Lattice). In a 2D
 * ground battle it is a turret on its tile, firing at invaders within BATTERY_REACH tiles until it is destroyed; a
 * destroyed battery is gone from the colony. A simulated invasion that wins destroys every battery it fought, and one
 * that fails destroys a share of them, as the troops it cost the defenders.
 */
export const BATTERY_TROOPS = 4
/** How far a Defense Battery fires on the ground, in tiles from its own tile's centre (its tile and the eight around it). */
export const BATTERY_REACH = 1.5
/** The game keeps this many battle reports (all empires together). */
export const BATTLE_REPORT_LIMIT = 30
