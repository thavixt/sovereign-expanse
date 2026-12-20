// Relations between empires (see docs/DIPLOMACY.md): who is at war with whom. Pure lookups
// with no other simulation imports, so every module can ask. With diplomacy off (a new-game
// option), every empire is at war with every other, as before diplomacy existed.
import type { EmpireId, GameState, Relation } from '../types'

/** The key of a pair of empires in `GameState.relations` (the two ids in order). */
export const pairKey = (a: EmpireId, b: EmpireId): string => (a < b ? `${a}|${b}` : `${b}|${a}`)

/** The relation between two empires, or undefined if they haven't met. */
export const relationOf = (state: Pick<GameState, 'relations'>, a: EmpireId, b: EmpireId): Relation | undefined => state.relations[pairKey(a, b)]

export const diplomacyOn = (state: Pick<GameState, 'options'>): boolean => state.options.diplomacy === true

/** A pseudo-empire outside the turn order (the pirates, a mission's sentinels): no economy, AI or sight, always at war. */
export const isOutsider = (empire: { pirate: boolean; sentinel?: boolean } | undefined): boolean => !!empire && (empire.pirate || empire.sentinel === true)

/**
 * Whether two empires fight: always with diplomacy off or with the pirates (or sentinels); otherwise only
 * while at war (empires that haven't met are at peace).
 */
export function atWar(state: Pick<GameState, 'options' | 'relations' | 'empires'>, a: EmpireId, b: EmpireId): boolean {
  if (a === b) return false
  if (!diplomacyOn(state) || isOutsider(state.empires[a]) || isOutsider(state.empires[b])) return true
  return relationOf(state, a, b)?.status === 'war'
}

/**
 * Whether an empire is in a war (for its people's mood): with diplomacy, a declared war with another
 * empire (the pirates don't count); without it, where everyone is always at war, a battle it is
 * fighting now.
 */
export function inAWar(state: Pick<GameState, 'options' | 'relations' | 'battles'>, empireId: EmpireId): boolean {
  if (!diplomacyOn(state)) return Object.values(state.battles).some((battle) => battle.sides.some((side) => side.empireId === empireId))
  return Object.entries(state.relations).some(([key, relation]) => relation.status === 'war' && key.split('|').includes(empireId))
}

/** Records a battle between empires at war (for war-weariness): `lastBattle` of every pair among them that has met. */
export function noteBattle(state: GameState, empires: readonly EmpireId[]): GameState {
  let relations = state.relations
  for (const a of empires) {
    for (const b of empires) {
      const key = pairKey(a, b)
      const relation = relations[key]
      if (a >= b || !relation || relation.status !== 'war' || relation.lastBattle === state.tick) continue
      relations = { ...relations, [key]: { ...relation, lastBattle: state.tick } }
    }
  }
  return relations === state.relations ? state : { ...state, relations }
}

/** Records a colony taken by `taker` from `loser` during their war. */
export function noteCapture(state: GameState, taker: EmpireId, loser: EmpireId): GameState {
  const key = pairKey(taker, loser)
  const relation = state.relations[key]
  if (!relation) return state
  const captured = { ...relation.captured, [taker]: (relation.captured[taker] ?? 0) + 1 }
  return { ...state, relations: { ...state.relations, [key]: { ...relation, captured } } }
}

/** Whether two empires are allies (see alliances.ts). */
export const allied = (state: Pick<GameState, 'relations'>, a: EmpireId, b: EmpireId): boolean => a !== b && relationOf(state, a, b)?.alliance === true

/** An empire's allies still in the game, in turn order. */
export const alliesOf = (state: Pick<GameState, 'relations' | 'empireOrder' | 'empires'>, empireId: EmpireId): EmpireId[] =>
  state.empireOrder.filter((id) => state.empires[id].eliminatedAt === null && allied(state, empireId, id))
