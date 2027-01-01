// Dominance victory (GameOptions.dominance; docs/ENDGAME.md): an empire holding most of the galaxy's people for long
// enough wins, so a decided game ends as a race to hold on rather than a sweep of the last colonies.
import { DOMINANCE } from './data/endgame'
import { TICKS_PER_DAY } from './data/time'
import { severalHumans } from './players'
import { logEvent } from './state'
import type { EmpireId, GameState } from './types'

/** Each living empire's share of all the people in the galaxy's colonies. */
export function populationShares(state: GameState): Map<EmpireId, number> {
  const people = new Map<EmpireId, number>()
  let total = 0
  for (const planet of Object.values(state.planets)) {
    if (!planet.colony) continue
    people.set(planet.colony.owner, (people.get(planet.colony.owner) ?? 0) + planet.colony.population)
    total += planet.colony.population
  }
  return new Map([...people].map(([id, n]) => [id, total > 0 ? n / total : 0]))
}

/** The empire holding at least DOMINANCE.share of the galaxy's people, with at least two empires left; else null. */
export function dominantEmpire(state: GameState): EmpireId | null {
  const alive = state.empireOrder.filter((id) => state.empires[id].eliminatedAt === null)
  if (alive.length < 2) return null
  for (const [id, share] of populationShares(state)) if (share >= DOMINANCE.share && alive.includes(id)) return id
  return null
}

/** Days left before the dominant empire wins (at least 0), or null with no countdown running. */
export function dominanceDaysLeft(state: GameState): number | null {
  if (!state.dominance) return null
  return Math.max(0, DOMINANCE.days - Math.floor((state.tick - state.dominance.since) / TICKS_PER_DAY))
}

/**
 * Daily, before victory is checked: starts the countdown when an empire becomes dominant, drops it when it no longer
 * is, warns everyone when DOMINANCE.warningDays are left, and ends the game once it has run out. Off without the option and in campaign missions.
 */
export function dailyDominance(state: GameState): GameState {
  if (!state.options.dominance || state.campaign || state.outcome) return state
  const leader = dominantEmpire(state)
  const current = state.dominance ?? null
  let s = state
  if (current && current.empireId !== leader) {
    s = { ...s, dominance: null }
    for (const id of s.empireOrder) s = logEvent(s, id, { key: 'log.dominanceLost', params: { empire: current.empireId } })
  }
  if (leader && s.dominance?.empireId !== leader) {
    s = { ...s, dominance: { empireId: leader, since: s.tick } }
    for (const id of s.empireOrder) s = logEvent(s, id, { key: 'log.dominanceStarted', params: { empire: leader, days: DOMINANCE.days } })
    return s
  }
  const countdown = s.dominance
  if (!countdown) return s
  const left = dominanceDaysLeft(s)!
  // Nearly there: everyone is warned, once (the day the countdown reaches it).
  if (left === DOMINANCE.warningDays) {
    for (const id of s.empireOrder) s = logEvent(s, id, { key: 'log.dominanceNear', params: { empire: countdown.empireId, days: left } })
  }
  if (left > 0) return s
  // The countdown has run out: the dominant empire wins.
  const winner = countdown.empireId
  for (const id of s.empireOrder) s = logEvent(s, id, { key: 'log.dominanceVictory', params: { empire: winner } })
  if (severalHumans(s)) return { ...s, outcome: { result: winner === s.playerId ? 'victory' : 'defeat', tick: s.tick, winner } }
  return { ...s, outcome: { result: winner === s.playerId ? 'victory' : 'defeat', tick: s.tick } }
}
