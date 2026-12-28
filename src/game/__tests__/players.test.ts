import { describe, expect, it } from 'vitest'
import { contextFor } from '../ai/context'
import { attackRatio } from '../ai/fleets'
import { AI_AGGRESSION } from '../data/ai'
import { EMPIRE_COLORS } from '../data/empires'
import { TICKS_PER_DAY } from '../data/time'
import { pairKey } from '../diplomacy/relations'
import { dailyWarWarnings } from '../diplomacy/warnings'
import { colonyReport } from '../economy/economy'
import { difficultyOf, humansOf, resultFor, severalHumans } from '../players'
import { deserializeGame, serializeGame } from '../save'
import type { EmpireId, GameState, HumanSeat } from '../types'
import { edit, homeworld, newGame, run, step } from './helpers'

const SEATS: HumanSeat[] = [
  { name: 'Auric Reach', color: 0x3b82f6, species: 'concord' },
  { name: 'Tide Court', color: 0xef4444, species: 'tidebound' },
]
/** Two humans and two AI empires, the second AI on hard. */
const duo = (): GameState => newGame({ players: SEATS, rivals: 2, species: 'concord', aiDifficulties: ['normal', 'hard'] })

const withoutColonies = (s: GameState, empires: EmpireId[]) =>
  edit(s, (d) => {
    for (const p of Object.values(d.planets)) if (p.colony && empires.includes(p.colony.owner)) p.colony = null
  })

describe('several humans: setup', () => {
  it('gives every seat a human empire as chosen, then the AI empires', () => {
    const s = duo()
    const [a, b, c, d] = s.empireOrder
    expect(s.empireOrder).toHaveLength(4)
    expect(humansOf(s)).toEqual([a, b])
    expect(s.playerId).toBe(a)
    expect(severalHumans(s)).toBe(true)
    expect([s.empires[a].name, s.empires[b].name]).toEqual(['Auric Reach', 'Tide Court'])
    expect([s.empires[a].color, s.empires[b].color]).toEqual([0x3b82f6, 0xef4444])
    expect([s.empires[a].species, s.empires[b].species]).toEqual(['concord', 'tidebound'])
    expect([s.empires[a].title, s.empires[b].title]).toEqual([null, null])
    // The AI empires take other colours and, while any is left, species nobody has.
    expect(new Set(s.empireOrder.map((id) => s.empires[id].color)).size).toBe(4)
    expect(['concord', 'tidebound']).not.toContain(s.empires[c].species)
    expect(s.empires[c].species).not.toBe(s.empires[d].species)
    // Every AI has a memory; no human does.
    expect(Object.keys(s.ai).sort()).toEqual([c, d].sort())
    expect([s.empires[c].difficulty, s.empires[d].difficulty]).toEqual(['normal', 'hard'])
    // Every human has a homeworld of their own.
    expect(homeworld(s, b).colony!.owner).toBe(b)
  })

  it('leaves a one-human game exactly as before', () => {
    const before = newGame({ species: 'lithari' })
    const seat = { name: before.options.empireName, color: before.options.empireColor, species: 'lithari' as const }
    const after = newGame({ species: 'lithari', players: [seat] })
    expect(severalHumans(after)).toBe(false)
    expect({ ...after, options: before.options }).toEqual(before)
  })

  it('keeps seats to the galaxy and their colours apart, and allows no AI at all', () => {
    const crowded = newGame({ galaxySize: 'tiny', rivals: 1, players: [SEATS[0], { ...SEATS[1], color: SEATS[0].color }, { name: 'Third', color: 1 }, { name: 'Fourth', color: 2 }] })
    // A tiny galaxy holds three empires: all humans, no room for the AI.
    expect(crowded.empireOrder).toHaveLength(3)
    expect(crowded.options.rivals).toBe(0)
    expect(crowded.empires[crowded.empireOrder[1]].color).toBe(EMPIRE_COLORS.find((c) => c !== SEATS[0].color))
    expect(Object.keys(crowded.ai)).toEqual([])
  })

  it('round-trips through a save', () => {
    const s = duo()
    expect(deserializeGame(serializeGame(s))).toEqual(s)
  })
})

describe('several humans: difficulty per AI empire', () => {
  it('falls back to the game difficulty', () => {
    const s = duo()
    const [, b, c, d] = s.empireOrder
    expect(difficultyOf(s, c)).toBe('normal')
    expect(difficultyOf(s, d)).toBe('hard')
    expect(difficultyOf(s, b)).toBe(s.options.difficulty)
    const solo = newGame({ difficulty: 'easy' })
    expect(difficultyOf(solo, solo.empireOrder[1])).toBe('easy')
  })

  it('sets each AI empire production and boldness by its own', () => {
    const s = duo()
    const ai = s.empireOrder[2]
    const at = (difficulty: 'easy' | 'hard') => edit(s, (d) => void (d.empires[ai].difficulty = difficulty))
    const easy = at('easy')
    const hard = at('hard')
    expect(colonyReport(hard, homeworld(hard, ai)).credits).toBeGreaterThan(colonyReport(easy, homeworld(easy, ai)).credits)
    expect(attackRatio(contextFor(easy, ai))).toBeGreaterThan(attackRatio(contextFor(hard, ai)))
    // A human produces as before, whatever the setting.
    const human = s.empireOrder[1]
    const humanAt = (difficulty: 'easy' | 'hard') => edit(s, (d) => void (d.empires[human].difficulty = difficulty))
    expect(colonyReport(humanAt('easy'), homeworld(s, human)).credits).toBe(colonyReport(humanAt('hard'), homeworld(s, human)).credits)
  })
})

describe('several humans: the end of the game', () => {
  it('goes on when a human falls, and ends with the last empire standing', () => {
    const s = duo()
    const [a, b, c, d] = s.empireOrder
    const oneDown = step(withoutColonies(s, [b]))
    expect(oneDown.empires[b].eliminatedAt).not.toBeNull()
    expect(oneDown.outcome).toBeNull()
    const won = step(withoutColonies(oneDown, [c, d]))
    expect(won.outcome).toEqual({ result: 'victory', tick: won.tick, winner: a })
    expect(resultFor(won, a)).toBe('victory')
    expect(resultFor(won, b)).toBe('defeat')
    expect(deserializeGame(serializeGame(won))).toEqual(won)
  })

  it('ends in defeat for every human when the last of them falls with the AI left', () => {
    const s = duo()
    const [a, b] = s.empireOrder
    const lost = step(withoutColonies(s, [a, b]))
    expect(lost.outcome).toEqual({ result: 'defeat', tick: lost.tick, winner: null })
    expect(resultFor(lost, a)).toBe('defeat')
    expect(resultFor(lost, b)).toBe('defeat')
  })

  it('a guest can win', () => {
    const s = duo()
    const [a, b, c, d] = s.empireOrder
    const won = step(withoutColonies(s, [a, c, d]))
    expect(won.outcome).toEqual({ result: 'defeat', tick: won.tick, winner: b })
    expect(resultFor(won, b)).toBe('victory')
  })
})

describe('several humans: war warnings', () => {
  it('warns every human of an AI rival over its line, and never of another human', () => {
    const base = edit(newGame({ players: SEATS, rivals: 1, diplomacy: true }), (d) => {
      d.tick = (AI_AGGRESSION[d.options.difficulty].firstAttackDay + 1) * TICKS_PER_DAY
    })
    const [a, b, ai] = base.empireOrder
    const s = edit(base, (d) => {
      d.empires[ai].temperament = 'aggressive'
      d.empires[ai].credits = 0
      for (const [x, y] of [[a, ai], [b, ai], [a, b]] as const) {
        d.relations[pairKey(x, y)] = {
          status: 'peace', since: 0, truceUntil: null, lastBattle: null, captured: {}, treaty: false, declaredBy: null, warEndedAt: null,
          broken: [], lastProposal: null, trade: false, tradeCancelled: null, gifts: [], incidents: [1, 2, 3].map(() => ({ by: x === ai ? y : x, tick: d.tick })),
        }
      }
    })
    const warned = dailyWarWarnings(s)
    const warnings = warned.log.filter((e) => e.message.key === 'log.consideringWar')
    expect(warnings.map((e) => e.empireId).sort()).toEqual([a, b].sort())
    expect(warnings.every((e) => e.message.params?.empire === ai)).toBe(true)
  })
})

describe('several humans: handing an empire to the AI', () => {
  it('makes a guest empire the AI for good, at the difficulty chosen', () => {
    const s = duo()
    const [a, b] = s.empireOrder
    const handed = run(s, { type: 'handToAi', empireId: b, difficulty: 'easy' })
    expect(handed.empires[b].isPlayer).toBe(false)
    expect(difficultyOf(handed, b)).toBe('easy')
    expect(handed.ai[b]).toEqual({ colonies: {}, threats: {}, target: null })
    expect(humansOf(handed)).toEqual([a])
    expect(handed.log.filter((e) => e.message.key === 'log.handedToAi')).toHaveLength(handed.empireOrder.length)
    // Still a game of several humans: the last empire standing wins it.
    expect(severalHumans(handed)).toBe(true)
    expect(deserializeGame(serializeGame(handed))).toEqual(handed)
  })

  it('is refused for the host, an AI empire, and in a one-human game', () => {
    const s = duo()
    const [a, b, c] = s.empireOrder
    expect(() => run(s, { type: 'handToAi', empireId: a, difficulty: 'easy' })).toThrow(/notFound/)
    expect(() => run(s, { type: 'handToAi', empireId: c, difficulty: 'easy' })).toThrow(/alreadyAi/)
    const twice = run(s, { type: 'handToAi', empireId: b, difficulty: 'easy' })
    expect(() => run(twice, { type: 'handToAi', empireId: b, difficulty: 'easy' })).toThrow(/alreadyAi/)
    const solo = newGame()
    expect(() => run(solo, { type: 'handToAi', empireId: solo.empireOrder[1], difficulty: 'easy' })).toThrow(/notFound/)
  })
})
