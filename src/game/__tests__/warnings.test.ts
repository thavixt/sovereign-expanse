import { describe, expect, it } from 'vitest'
import { AI_AGGRESSION } from '../data/ai'
import { TICKS_PER_DAY } from '../data/time'
import { attitudeOf, warThreshold } from '../diplomacy/attitude'
import { pairKey, relationOf } from '../diplomacy/relations'
import { consideringWar, dailyWarWarnings } from '../diplomacy/warnings'
import { deserializeGame, serializeGame } from '../save'
import type { EmpireId, GameState, RelationStatus } from '../types'
import { edit, newGame } from './helpers'

const meet = (s: GameState, a: EmpireId, b: EmpireId, status: RelationStatus) =>
  edit(s, (d) => void (d.relations[pairKey(a, b)] = { status, since: s.tick, truceUntil: null, lastBattle: null, captured: {}, treaty: false, declaredBy: null, warEndedAt: null, broken: [], lastProposal: null, trade: false, tradeCancelled: null, gifts: [], incidents: [] }))

/** A game past the rivals' first attack day, where they have met the player at peace; `mood`: the rival's temperament. */
function game(mood: 'aggressive' | 'peaceful'): { s: GameState; rival: EmpireId } {
  const base = newGame({ diplomacy: true })
  const rival = base.empireOrder.find((id) => id !== base.playerId)!
  const s = edit(meet(base, rival, base.playerId, 'peace'), (d) => {
    d.tick = (AI_AGGRESSION[d.options.difficulty].firstAttackDay + 1) * TICKS_PER_DAY
    d.empires[rival].temperament = mood
    d.empires[rival].credits = 0
  })
  return { s, rival }
}
const lastKey = (s: GameState) => s.log.at(-1)?.message.key

describe('warnings of war', () => {
  it('a rival is considering war once its attitude reaches its war line', () => {
    const angry = game('aggressive')
    const calm = game('peaceful')
    expect(consideringWar(angry.s, angry.rival, angry.s.playerId)).toBe(attitudeOf(angry.s, angry.rival, angry.s.playerId).attitude <= warThreshold(angry.s, angry.rival))
    // Gifts win it over.
    const gifted = edit(angry.s, (d) => void (d.relations[pairKey(angry.rival, d.playerId)].gifts = [{ from: d.playerId, credits: 10_000, tick: d.tick }]))
    expect(consideringWar(gifted, angry.rival, gifted.playerId)).toBe(false)
    expect(consideringWar(calm.s, calm.rival, calm.s.playerId)).toBe(false)
  })

  it('the player is told once when a rival crosses its line, and when it steps back', () => {
    const { s: base, rival } = game('aggressive')
    // Make sure it is over its line: its spies were caught, again and again.
    const s = edit(base, (d) => void (d.relations[pairKey(rival, d.playerId)].incidents = [1, 2, 3].map(() => ({ by: d.playerId, tick: d.tick }))))
    expect(consideringWar(s, rival, s.playerId)).toBe(true)
    const warned = dailyWarWarnings(s)
    expect(lastKey(warned)).toBe('log.consideringWar')
    expect(relationOf(warned, rival, s.playerId)!.hostile).toEqual([rival])
    expect(dailyWarWarnings(warned).log).toEqual(warned.log)
    // The incidents forgotten (and a gift on top), it calms down.
    const forgiven = edit(warned, (d) => {
      const relation = d.relations[pairKey(rival, d.playerId)]
      relation.incidents = []
      relation.gifts = [{ from: d.playerId, credits: 10_000, tick: d.tick }]
    })
    const eased = dailyWarWarnings(forgiven)
    expect(lastKey(eased)).toBe('log.warEased')
    expect(relationOf(eased, rival, s.playerId)!.hostile).toEqual([])
    // Declaring war ends the warning without another line.
    const atWar = dailyWarWarnings(edit(warned, (d) => void (d.relations[pairKey(rival, d.playerId)].status = 'war')))
    expect(lastKey(atWar)).toBe('log.consideringWar')
    expect(relationOf(atWar, rival, s.playerId)!.hostile).toEqual([])
    expect(deserializeGame(serializeGame(warned))).toEqual(warned)
  })

  it('stays quiet before the first attack day and without diplomacy', () => {
    const { s, rival } = game('aggressive')
    const early = edit(s, (d) => void (d.tick = 0))
    expect(consideringWar(early, rival, s.playerId)).toBe(false)
    const off = edit(s, (d) => void (d.options.diplomacy = false))
    expect(dailyWarWarnings(off)).toBe(off)
  })
})
