// Surrender (docs/ENDGAME.md): a computer rival that has lost its war offers to give up everything to the empire
// beating it, late in a game. Accepted, every colony it holds goes to the victor and it is out of the game (victory.ts
// sees it has no colonies left). Judged from what it knows, like everything the AI does.
import { fleetsStrength } from '../ai/strength'
import { CAPITULATION } from '../data/endgame'
import { TICKS_PER_DAY } from '../data/time'
import { logEvent, rememberOrders, noteLostColony, withPlanet } from '../state'
import type { EmpireId, GameMessage, GameState } from '../types'
import { offerToPlayer } from './diplomacy'
import { atWar, isOutsider } from './relations'

/** The empires still in the game (not the pirates or sentinels). */
const living = (state: GameState) => state.empireOrder.filter((id) => state.empires[id].eliminatedAt === null)

/** Why `loser` would surrender to `victor` now: its war against them is lost, as far as it knows. */
export function hopeless(state: GameState, loser: EmpireId, victor: EmpireId): boolean {
  if (!atWar(state, loser, victor)) return false
  // The victor holds a colony it took from it.
  const taken = Object.entries(state.lostColonies ?? {}).some(([planetId, byLoser]) => byLoser?.[loser] === victor && state.planets[planetId as keyof GameState['planets']].colony?.owner === victor)
  if (!taken) return false
  const memory = state.ai[loser]
  if (!memory) return false
  let own = 0
  for (const planet of Object.values(state.planets)) if (planet.colony?.owner === loser) own += planet.colony.population
  const theirs = Object.values(memory.colonies).reduce((sum, c) => sum + (c.owner === victor ? c.population : 0), 0)
  if (own > CAPITULATION.populationRatio * theirs) return false
  const fleets = fleetsStrength(state, Object.values(state.fleets).filter((f) => f.owner === loser))
  const forces = Object.values(memory.threats).reduce((sum, t) => sum + (t.owner === victor ? t.strength : 0), 0)
  return fleets <= CAPITULATION.strengthRatio * forces
}

/**
 * Daily, after the AI: a beaten computer rival offers to surrender, to a human as a proposal, to a computer empire
 * accepted at once. Late only (at most CAPITULATION.maxEmpires left), never in campaign missions.
 */
export function dailyCapitulation(state: GameState): GameState {
  if (state.campaign || state.outcome) return state
  const alive = living(state)
  if (alive.length > CAPITULATION.maxEmpires) return state
  let s = state
  for (const loser of alive) {
    const empire = s.empires[loser]
    if (empire.isPlayer || empire.dormant || empire.eliminatedAt !== null) continue
    if (empire.surrenderOfferedAt !== undefined && s.tick - empire.surrenderOfferedAt < CAPITULATION.cooldownDays * TICKS_PER_DAY) continue
    if (s.proposals.some((p) => p.from === loser && p.kind === 'surrender')) continue
    const victor = alive.find((id) => id !== loser && !isOutsider(s.empires[id]) && s.empires[id].eliminatedAt === null && hopeless(s, loser, id))
    if (!victor) continue
    s = { ...s, empires: { ...s.empires, [loser]: { ...empire, surrenderOfferedAt: s.tick } } }
    s = s.empires[victor].isPlayer ? offerToPlayer(s, loser, victor, 'surrender') : annex(s, loser, victor)
  }
  return s
}

/** Accepting a surrender while a 2D battle or landing between the two waits is refused (the battle must be fought first). */
export function validateAcceptSurrender(state: GameState, a: EmpireId, b: EmpireId): GameMessage | null {
  const waiting = state.pendingBattles.some((systemId) =>
    Object.values(state.fleets).some((f) => f.systemId === systemId && f.path.length === 0 && (f.owner === a || f.owner === b)),
  )
  const landing = state.pendingInvasions.some((p) => [a, b].includes(state.fleets[p.fleetId]?.owner))
  return waiting || landing ? { key: 'error.fleetInBattle' } : null
}

/**
 * The surrender: every colony of `loser` goes to `victor` as a seceding colony would (people and buildings kept; queues,
 * orders, defense and unrest reset; the loser's orders remembered), and everyone is told. With no colonies left the
 * loser is out at the next victory check.
 */
export function annex(state: GameState, loser: EmpireId, victor: EmpireId): GameState {
  let s = state
  for (const planet of Object.values(state.planets)) {
    if (planet.colony?.owner !== loser) continue
    const colony = { ...planet.colony, owner: victor, construction: [], shipQueue: [], repeatShip: null, rallyPoint: null, defense: 0, unrest: 0, agitatedUntil: null, buildMode: 'manual' as const, taxRate: 'normal' as const }
    s = withPlanet(noteLostColony(rememberOrders(s, planet), planet, victor), { ...planet, colony })
  }
  for (const id of s.empireOrder) s = logEvent(s, id, { key: 'log.surrendered', params: { empire: loser, target: victor } })
  return s
}
