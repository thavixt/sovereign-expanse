// The Dominion's sentinels: a guard faction of campaign missions. Like the pirates (pirates.ts) they
// are one pseudo-empire (SENTINEL_ID) in `state.empires`, never in `empireOrder`: no economy, AI,
// sight or log, always at war with everyone, never eliminated, and they own no colonies. Unlike the
// pirates they have no orders at all: their fleets hold the system they were put in and fight
// whoever comes. They are drawn with the Ashen Choir's ships (Dominion machines).
import { SENTINEL_COLOR, SENTINEL_ID } from '../data/sentinels'
import { addFleet, newShips, outsiderEmpire } from '../state'
import type { GameState, ShipType, SystemId } from '../types'

/** The sentinels' pseudo-empire, made the first time (a raid can be sent under its flag: see sendRaid). */
export function withSentinels(state: GameState, homeSystemId: SystemId = state.empires[state.playerId].homeSystemId): GameState {
  if (state.empires[SENTINEL_ID]) return state
  return { ...state, empires: { ...state.empires, [SENTINEL_ID]: { ...outsiderEmpire(SENTINEL_ID, SENTINEL_COLOR, homeSystemId, 'sentinel'), species: 'choir' } } }
}

/** A sentinel fleet of these ships at the system (the sentinels' pseudo-empire is made the first time). */
export function addSentinels(state: GameState, systemId: SystemId, ships: readonly ShipType[]): GameState {
  const s = withSentinels(state, systemId)
  const [built, s1] = newShips(s, ships, SENTINEL_ID)
  return addFleet(s1, SENTINEL_ID, systemId, built)[1]
}

/** Whether any sentinel ship is left. */
export const sentinelsLeft = (state: GameState): boolean => Object.values(state.fleets).some((f) => f.owner === SENTINEL_ID)
