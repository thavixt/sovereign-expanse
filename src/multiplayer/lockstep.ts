// Lockstep (docs/MULTIPLAYER.md): every device runs the same simulation, and only commands travel.
// The host owns the clock and sends frames ("these commands, then step to tick N"); guests apply them
// in order. Pure: no network, no storage.
import { applyCommand } from '../game/commands'
import { TICKS_PER_DAY, TICKS_PER_SECOND } from '../game/data/time'
import { serializeGame } from '../game/save'
import { step } from '../game/step'
import type { GameState } from '../game/types'
import type { Frame, OnlineSpeed } from './protocol'

/** Every order, the host's too, takes effect this long after it was given (real time), so nobody has a head start. */
export const ORDER_DELAY_SECONDS = 0.3

/** An order stamped for further ahead than this (real time) is malformed. */
export const MAX_ORDER_AHEAD_SECONDS = 2

/** Days of the host's own hashes kept to compare guests' with. */
export const HASH_DAYS_KEPT = 10

/** The order delay in ticks at a speed: 3 at 1×, 6 at 2×, 12 at 4×. */
export const orderDelay = (speed: OnlineSpeed): number => Math.round(ORDER_DELAY_SECONDS * TICKS_PER_SECOND * speed)

/** The furthest ahead of the host's tick an order may be stamped. */
export const maxOrderAhead = (speed: OnlineSpeed): number => Math.round(MAX_ORDER_AHEAD_SECONDS * TICKS_PER_SECOND * speed)

/**
 * One tick of an online game, the same on every device: the AI plays the empires no human commands,
 * and every battle is simulated (no 2D battles online yet).
 */
export const stepOnline = (state: GameState): GameState => step(state, undefined, null, null)

/**
 * Applies a frame to the state it follows: its commands in order (each validated again, as on the
 * host, so a refused one changes nothing), then one tick. A game that has ended stays as it is.
 */
export function applyFrame(state: GameState, frame: Frame): GameState {
  let s = state
  for (const { command } of frame.commands) s = applyCommand(s, command)
  return stepOnline(s)
}

/** Hashes are compared at the start of every game day. */
export const isHashTick = (tick: number): boolean => tick % TICKS_PER_DAY === 0

/** A fast hash (32-bit FNV-1a, as 8 hex digits) of the whole state, the same on every device for the same state. */
export function stateHash(state: GameState): string {
  const text = serializeGame(state)
  let hash = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return (hash >>> 0).toString(16).padStart(8, '0')
}
