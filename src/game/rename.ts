// Renaming an empire during a game (the player clicks their name in the top bar); not in campaign missions. It costs
// credits by the empire's population: a big empire has more banners, seals and maps to redo.
import { EMPIRE_NAME_MAX, RENAME_COST } from './data/empires'
import { cantPay, charge, creditPrice } from './economy/money'
import { coloniesOf, logEvent } from './state'
import type { EmpireId, GameMessage, GameState } from './types'

/** Credits a new name costs the empire now (see creditPrice for an empire that pays in alloys). */
export function renameCost(state: GameState, empireId: EmpireId): number {
  const population = coloniesOf(state, empireId).reduce((sum, p) => sum + p.colony!.population, 0)
  return Math.max(RENAME_COST.min, Math.round(RENAME_COST.perPopulation * population))
}

export function validateRename(state: GameState, empireId: EmpireId, name: string): GameMessage | null {
  // A mission's empire has the name its story gives it.
  if (state.campaign) return { key: 'error.locked' }
  const empire = state.empires[empireId]
  const clean = name.trim()
  if (clean.length === 0) return { key: 'error.nameEmpty' }
  if (clean.length > EMPIRE_NAME_MAX) return { key: 'error.nameTooLong', params: { count: EMPIRE_NAME_MAX } }
  if (empire.title === null && clean === empire.name) return { key: 'error.nameUnchanged' }
  return cantPay(empire, creditPrice(empire, renameCost(state, empireId)))
}

/** Pays and takes the new name (as typed: no generated title any more). */
export function renameEmpire(state: GameState, empireId: EmpireId, name: string): GameState {
  const empire = state.empires[empireId]
  const s = charge(state, empireId, creditPrice(empire, renameCost(state, empireId)))
  const clean = name.trim()
  const renamed = { ...s, empires: { ...s.empires, [empireId]: { ...s.empires[empireId], name: clean, title: null } } }
  return logEvent(renamed, empireId, { key: 'log.empireRenamed', params: { name: clean } })
}
