// Elimination, victory and defeat. An empire that has lost its last colony is out of the
// game, and its fleets disband. The player wins when every rival is out (or every one left is an ally) and loses
// when they are out; with several humans, the last empire standing wins (severalHumansOutcome). The game then
// ends and its state no longer changes.
import { allied } from './diplomacy/relations'
import { severalHumans } from './players'
import { logEvent } from './state'
import type { EmpireId, GameState } from './types'

/** Marks empires that have just lost their last colony, then ends the game if that decides it. */
export function checkVictory(state: GameState): GameState {
  if (state.outcome) return state
  const owners = new Set<EmpireId>()
  for (const planet of Object.values(state.planets)) if (planet.colony) owners.add(planet.colony.owner)

  let s = state
  for (const id of state.empireOrder) {
    const empire = s.empires[id]
    if (empire.eliminatedAt !== null || owners.has(id)) continue
    // Its remaining fleets disband: with no worlds left they can't besiege or block anyone.
    const fleets = Object.fromEntries(Object.entries(s.fleets).filter(([, f]) => f.owner !== id))
    s = { ...s, fleets, empires: { ...s.empires, [id]: { ...empire, eliminatedAt: s.tick } } }
    for (const other of state.empireOrder) s = logEvent(s, other, { key: 'log.empireEliminated', params: { empire: id } })
  }

  if (severalHumans(s)) return severalHumansOutcome(s)
  const player = s.empires[s.playerId]
  if (player.eliminatedAt !== null) return { ...s, outcome: { result: 'defeat', tick: s.tick } }
  const rivals = s.empireOrder.filter((id) => id !== s.playerId && s.empires[id].eliminatedAt === null)
  // A campaign mission is won by its goals (campaign/), not by taking every rival's last colony.
  if (s.campaign) return s
  if (rivals.length === 0) return { ...s, outcome: { result: 'victory', tick: s.tick } }
  // Allied victory: every rival still in the game is the player's ally.
  if (rivals.every((id) => allied(s, s.playerId, id))) return { ...s, outcome: { result: 'victory', tick: s.tick, allied: true } }
  return s
}

/**
 * Several humans: a human who falls is out (their device shows the defeat), and the game goes on for the
 * others. It ends when one empire is left (`winner`), or when no human is left (`winner: null`, a defeat for
 * every human). No allied victory yet.
 */
function severalHumansOutcome(s: GameState): GameState {
  const alive = s.empireOrder.filter((id) => s.empires[id].eliminatedAt === null)
  const winner = alive.length === 1 ? alive[0] : alive.some((id) => s.empires[id].isPlayer) ? undefined : null
  if (winner === undefined) return s
  return { ...s, outcome: { result: winner === s.playerId ? 'victory' : 'defeat', tick: s.tick, winner } }
}

export interface EmpireSummary {
  /** Systems with at least one of its colonies. */
  systems: number
  colonies: number
  population: number
  shipsBuilt: number
  shipsLost: number
  /** Ships it has now. */
  ships: number
}

/** End-screen numbers for one empire. */
export function empireSummary(state: GameState, empireId: EmpireId): EmpireSummary {
  const colonies = Object.values(state.planets).filter((p) => p.colony?.owner === empireId)
  const empire = state.empires[empireId]
  return {
    systems: new Set(colonies.map((p) => p.systemId)).size,
    colonies: colonies.length,
    population: colonies.reduce((sum, p) => sum + p.colony!.population, 0),
    shipsBuilt: empire.shipsBuilt,
    shipsLost: empire.shipsLost,
    ships: Object.values(state.fleets).reduce((sum, f) => sum + (f.owner === empireId ? f.ships.length : 0), 0),
  }
}
