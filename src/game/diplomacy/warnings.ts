// Warnings of war: a computer rival whose attitude toward a human player has fallen to its war line
// (warThreshold) will declare war as soon as it is strong enough. That player is told once when
// one crosses the line, and again when it calms down; Relation.hostile remembers who is over it.
import { difficultyOf, humansOf } from '../players'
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
  if (state.tick < AI_AGGRESSION[difficultyOf(state, ai)].firstAttackDay * TICKS_PER_DAY) return false
  return attitudeOf(state, ai, target).attitude <= warThreshold(state, ai)
}

/** Daily: tells every human of computer rivals that have crossed their war line toward them, or stepped back from it. */
export function dailyWarWarnings(state: GameState): GameState {
  if (!state.options.diplomacy) return state
  let s = state
  for (const player of humansOf(state)) s = warnPlayer(s, player)
  return s
}

function warnPlayer(state: GameState, player: EmpireId): GameState {
  let s = state
  for (const rival of state.empireOrder) {
    // Only the AI "considers" war: another human just declares it.
    if (s.empires[rival].isPlayer || s.empires[rival].eliminatedAt !== null || s.empires[player].eliminatedAt !== null) continue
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
