// No allied victory: the game ends with one empire left. When every rival still in the game is the player's ally,
// each of them is given a day of its own, 30–60 days ahead (ENDGAME.delayDays, at least spacingDays apart, from the
// game's seed so nothing else shifts), so the notices come one by one; on it, still an ally, it gives notice
// (log.allianceEnding) and ends the alliance ENDGAME.noticeDays later (endAlliance, with its usual truce). One the
// player broke with meanwhile gives none, but holds the grudge all the same. From the notice on it holds a grudge (the `endgame` attitude factor, for good: only one can rule), so
// its own war logic turns on the player once it feels strong enough, and neither side can ally with the other again.
// Not in campaign missions (won by their goals, alliances locked) nor with several humans.
import { ENDGAME } from '../data/diplomacy'
import { TICKS_PER_DAY } from '../data/time'
import { severalHumans } from '../players'
import { Rng, seedFromString } from '../rng'
import { logEvent } from '../state'
import type { EmpireId, GameState } from '../types'
import { endAlliance } from './alliances'
import { withRelation } from './diplomacy'
import { allied, relationOf } from './relations'

/** Whether `a` and `b` have come to the end: one of them gave the other notice (see above). */
export const endgameBetween = (state: GameState, a: EmpireId, b: EmpireId): boolean => relationOf(state, a, b)?.endgameSince != null

/** Daily: notice from allies who are all the player has left as rivals, and alliances ending once it runs out. */
export function dailyEndgame(state: GameState): GameState {
  if (!state.options.diplomacy || state.campaign || severalHumans(state) || state.outcome) return state
  const player = state.playerId
  if (state.empires[player].eliminatedAt !== null) return state
  let s = state
  const rivals = s.empireOrder.filter((id) => id !== player && s.empires[id].eliminatedAt === null)
  // Every rival left is an ally: each gets its day of notice (once), spaced from the others'.
  if (rivals.length > 0 && rivals.every((id) => allied(s, player, id))) {
    const taken = rivals.map((id) => relationOf(s, player, id)?.endgameNoticeAt).filter((t): t is number => t != null)
    for (const rival of rivals) {
      const relation = relationOf(s, player, rival)
      if (relation?.endgameNoticeAt != null || relation?.endgameSince != null) continue
      const rng = new Rng(seedFromString(`${s.options.seed}:endgame:${rival}`))
      let at = s.tick + Math.round(rng.range(ENDGAME.delayDays.min, ENDGAME.delayDays.max)) * TICKS_PER_DAY
      while (taken.some((t) => Math.abs(t - at) < ENDGAME.spacingDays * TICKS_PER_DAY)) at += ENDGAME.spacingDays * TICKS_PER_DAY
      taken.push(at)
      s = withRelation(s, player, rival, { endgameNoticeAt: at })
    }
  }
  // A notice falls due: given if still an ally; the grudge either way.
  for (const rival of rivals) {
    const relation = relationOf(s, player, rival)
    if (relation?.endgameNoticeAt == null || relation.endgameSince != null || s.tick < relation.endgameNoticeAt) continue
    s = withRelation(s, player, rival, { endgameSince: s.tick })
    if (!allied(s, player, rival)) continue
    s = logEvent(s, player, { key: 'log.allianceEnding', params: { empire: rival, days: ENDGAME.noticeDays } })
    s = logEvent(s, rival, { key: 'log.allianceEnding', params: { empire: player, days: ENDGAME.noticeDays } })
  }
  // The notice runs out: the alliance ends (by them).
  for (const rival of rivals) {
    const since = relationOf(s, player, rival)?.endgameSince
    if (since == null || !allied(s, player, rival) || s.tick < since + ENDGAME.noticeDays * TICKS_PER_DAY) continue
    s = endAlliance(s, rival, player)
  }
  return s
}
