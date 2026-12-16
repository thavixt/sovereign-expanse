// Warnings of war: a computer rival whose attitude toward the player has fallen to its war line
// (warThreshold) will declare war as soon as it is strong enough. The player is told once when
// one crosses the line, and again when it calms down; Relation.hostile remembers who is over it.
import { AI_AGGRESSION } from '../data/ai'
import { TICKS_PER_DAY } from '../data/time'
import { logEvent } from '../state'
import type { EmpireId, GameState } from '../types'
import { attitudeOf, warThreshold } from './attitude'
import { pairKey, relationOf } from './relations'

/** `ai` is at peace with `target` (and no truce holds it back), but dislikes it enough to declare war once strong enough. */
export function consideringWar(state: GameState, ai: EmpireId, target: EmpireId): boolean {
  const relation = relationOf(state, ai, target)
  if (!relation || relation.status !== 'peace') return false
  if (relation.truceUntil !== null && state.tick < relation.truceUntil) return false
  if (state.tick < AI_AGGRESSION[state.options.difficulty].firstAttackDay * TICKS_PER_DAY) return false
  return attitudeOf(state, ai, target).attitude <= warThreshold(state, ai)
}

/** Daily: tells the player of rivals that have crossed their war line toward them, or stepped back from it. */
export function dailyWarWarnings(state: GameState): GameState {
  if (!state.options.diplomacy) return state
  const player = state.playerId
  let s = state
  for (const rival of state.empireOrder) {
    if (rival === player || s.empires[rival].eliminatedAt !== null || s.empires[player].eliminatedAt !== null) continue
    const relation = relationOf(s, rival, player)
    if (!relation) continue
    const was = relation.hostile?.includes(rival) ?? false
    const now = consideringWar(s, rival, player)
    if (was === now) continue
    const hostile = now ? [...(relation.hostile ?? []), rival] : (relation.hostile ?? []).filter((id) => id !== rival)
    s = { ...s, relations: { ...s.relations, [pairKey(rival, player)]: { ...relation, hostile } } }
    // Stepping back by going to war is no news worth a line: the declaration says it all.
    if (now) s = logEvent(s, player, { key: 'log.consideringWar', params: { empire: rival } })
    else if (relation.status === 'peace') s = logEvent(s, player, { key: 'log.warEased', params: { empire: rival } })
  }
  return s
}
