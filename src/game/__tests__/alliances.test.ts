import { describe, expect, it } from 'vitest'
import { validateCommand } from '../commands'
import { ALLIANCE, PROPOSAL_DAYS } from '../data/diplomacy'
import { TICKS_PER_DAY } from '../data/time'
import { attitudeOf } from '../diplomacy/attitude'
import { acceptsAlliance } from '../diplomacy/alliances'
import { expireProposals } from '../diplomacy/diplomacy'
import { allied, pairKey, relationOf } from '../diplomacy/relations'
import { visibleSystems } from '../galaxy/visibility'
import { deserializeGame, serializeGame } from '../save'
import { checkVictory } from '../victory'
import type { Command, EmpireId, GameState, Relation } from '../types'
import { edit, homeworld, newGame, run } from './helpers'

const DAY = TICKS_PER_DAY
const diplomatic = () => edit(newGame({ diplomacy: true }), (d) => void (d.fleets = {}))

/** The two have met, at peace (or war), with or without trade and an alliance. */
const relate = (s: GameState, a: EmpireId, b: EmpireId, change: Partial<Relation> = {}) =>
  edit(s, (d) => {
    d.relations[pairKey(a, b)] = {
      status: 'peace',
      since: 0,
      truceUntil: null,
      lastBattle: null,
      captured: {},
      treaty: false,
      declaredBy: null,
      warEndedAt: null,
      broken: [],
      lastProposal: null,
      trade: false,
      tradeCancelled: null,
      gifts: [],
      incidents: [],
      ...change,
    }
  })

/** Makes the AI like `other` warmly (gifts), so it accepts an alliance. */
const warm = (s: GameState, ai: EmpireId, other: EmpireId) =>
  edit(s, (d) => void (d.relations[pairKey(ai, other)].gifts = [{ from: other, credits: 2000, tick: d.tick }]))

const propose = (from: EmpireId, to: EmpireId): Command => ({ type: 'proposeAlliance', empireId: from, target: to })

describe('forming an alliance', () => {
  it('needs a trade agreement, at peace', () => {
    const s = diplomatic()
    const rival = s.empireOrder[1]
    expect(validateCommand(relate(s, s.playerId, rival), propose(s.playerId, rival))?.key).toBe('error.needsTrade')
    expect(validateCommand(relate(s, s.playerId, rival, { status: 'war', trade: true }), propose(s.playerId, rival))?.key).toBe('error.notAtPeace')
    expect(validateCommand(relate(s, s.playerId, rival, { trade: true }), propose(s.playerId, rival))).toBeNull()
    expect(validateCommand(relate(s, s.playerId, rival, { trade: true, alliance: true }), propose(s.playerId, rival))?.key).toBe('error.alreadyAllied')
  })

  it('a computer rival accepts when it likes the proposer warmly', () => {
    const s = diplomatic()
    const rival = s.empireOrder[1]
    const cold = relate(s, s.playerId, rival, { trade: true })
    const refused = run(cold, propose(s.playerId, rival))
    expect(allied(refused, s.playerId, rival)).toBe(false)
    expect(refused.log.at(-1)!.message).toEqual({ key: 'log.allianceRefused', params: { empire: rival } })

    const liked = warm(cold, rival, s.playerId)
    expect(attitudeOf(liked, rival, s.playerId).attitude).toBeGreaterThanOrEqual(ALLIANCE.accept)
    const formed = run(liked, propose(s.playerId, rival))
    expect(allied(formed, s.playerId, rival)).toBe(true)
    expect(attitudeOf(formed, rival, s.playerId).factors).toContainEqual({ reason: 'allied', points: ALLIANCE.bonus })
  })

  it("refuses a proposer at war with one of its allies", () => {
    const s = diplomatic()
    const [, a, b] = s.empireOrder
    let t = relate(relate(s, s.playerId, a, { trade: true }), a, b, { trade: true, alliance: true })
    t = warm(relate(t, s.playerId, b, { status: 'war' }), a, s.playerId)
    expect(acceptsAlliance(t, a, s.playerId)).toBe(false)
  })

  it('reaches a human as a proposal', () => {
    const s = diplomatic()
    const rival = s.empireOrder[1]
    const t = relate(s, s.playerId, rival, { trade: true })
    const offered = run(t, propose(rival, s.playerId))
    const proposal = offered.proposals.at(-1)!
    expect(proposal).toMatchObject({ kind: 'alliance', from: rival, to: s.playerId })
    const accepted = run(offered, { type: 'answerProposal', empireId: s.playerId, proposalId: proposal.id, accept: true })
    expect(allied(accepted, s.playerId, rival)).toBe(true)
  })

  it('is locked in campaign missions', () => {
    const s = relate(diplomatic(), 'e0' as EmpireId, 'e1' as EmpireId, { trade: true })
    const mission = { ...s, campaign: { mission: 'strangers', goal: 0, story: null, locks: [], refs: {} } } as unknown as GameState
    expect(validateCommand(mission, propose(mission.playerId, mission.empireOrder[1]))?.key).toBe('error.locked')
    expect(acceptsAlliance(warm(mission, mission.empireOrder[1], mission.playerId), mission.empireOrder[1], mission.playerId)).toBe(false)
  })
})

describe('allies', () => {
  const alliance = () => {
    const s = diplomatic()
    const [, a, b] = s.empireOrder
    return { s: relate(s, s.playerId, a, { trade: true, alliance: true }), a, b }
  }

  it('share what their colonies and fleets see', () => {
    const { s, a } = alliance()
    const allySees = homeworld(s, a).systemId
    const alone = relate(s, s.playerId, a, { trade: true })
    expect(visibleSystems(alone, s.playerId).has(allySees)).toBe(false)
    expect(visibleSystems(s, s.playerId).has(allySees)).toBe(true)
  })

  it("can't declare war on each other", () => {
    const { s, a } = alliance()
    expect(validateCommand(s, { type: 'declareWar', empireId: a, target: s.playerId })?.key).toBe('error.allied')
  })

  it('a computer ally joins a war declared on its ally, without calling its own allies', () => {
    const s0 = diplomatic()
    const [, a, b, c] = s0.empireOrder
    // a is allied with b; b is allied with c; the player declares war on a.
    let s = relate(relate(s0, a, b, { trade: true, alliance: true }), b, c, { trade: true, alliance: true })
    s = relate(relate(s, s.playerId, a), s.playerId, b)
    const after = run(s, { type: 'declareWar', empireId: s.playerId, target: a })
    expect(relationOf(after, b, s.playerId)?.status).toBe('war')
    expect(after.log.some((e) => e.message.key === 'log.allyJoinedWar' && e.message.params?.empire === b)).toBe(true)
    // b joined, but joining calls no one: c stays at peace.
    expect(relationOf(after, c, s.playerId)?.status ?? 'peace').toBe('peace')
  })

  it('a computer ally under a truce with the attacker stays out', () => {
    const s0 = diplomatic()
    const [, a, b] = s0.empireOrder
    let s = relate(s0, a, b, { trade: true, alliance: true })
    s = relate(relate(s, s.playerId, a), s.playerId, b, { truceUntil: s.tick + 50 * DAY })
    const after = run(s, { type: 'declareWar', empireId: s.playerId, target: a })
    expect(relationOf(after, b, s.playerId)?.status).toBe('peace')
  })

  it('a human ally is asked; refusing ends the alliance, and so does letting it lapse', () => {
    const { s, a, b } = alliance()
    const t = relate(relate(s, b, a), b, s.playerId)
    const called = run(t, { type: 'declareWar', empireId: b, target: a })
    const call = called.proposals.find((p) => p.kind === 'joinWar')!
    expect(call).toMatchObject({ from: a, to: s.playerId, against: b })
    expect(relationOf(called, s.playerId, b)?.status).toBe('peace')

    const joined = run(called, { type: 'answerProposal', empireId: s.playerId, proposalId: call.id, accept: true })
    expect(relationOf(joined, s.playerId, b)?.status).toBe('war')
    expect(allied(joined, s.playerId, a)).toBe(true)

    const refused = run(called, { type: 'answerProposal', empireId: s.playerId, proposalId: call.id, accept: false })
    expect(allied(refused, s.playerId, a)).toBe(false)
    expect(relationOf(refused, s.playerId, a)?.allianceEnded?.by).toBe(s.playerId)

    const lapsed = expireProposals({ ...called, tick: called.tick + PROPOSAL_DAYS * DAY })
    expect(allied(lapsed, s.playerId, a)).toBe(false)
  })

  it('ending one brings a truce and a grudge', () => {
    const { s, a } = alliance()
    const ended = run(s, { type: 'endAlliance', empireId: s.playerId, target: a })
    const relation = relationOf(ended, s.playerId, a)!
    expect(relation.alliance).toBe(false)
    expect(relation.truceUntil).toBe(s.tick + ALLIANCE.truceDays * DAY)
    expect(validateCommand(ended, { type: 'declareWar', empireId: s.playerId, target: a })?.key).toBe('error.truce')
    expect(attitudeOf(ended, a, s.playerId).factors).toContainEqual({ reason: 'allianceEnded', points: ALLIANCE.ended })
  })

  it('win together: allied victory when every rival left is an ally', () => {
    const s0 = diplomatic()
    const [, a, b, c] = s0.empireOrder
    let s = relate(s0, s0.playerId, a, { trade: true, alliance: true })
    // Every other rival is out.
    s = edit(s, (d) => {
      for (const id of [b, c]) {
        for (const p of Object.values(d.planets)) if (p.colony?.owner === id) p.colony = null
      }
    })
    expect(checkVictory(s).outcome).toMatchObject({ result: 'victory', allied: true })
    expect(checkVictory(relate(s, s.playerId, a, { trade: true })).outcome).toBeNull()
  })

  it('survives a save round trip, a call to arms included', () => {
    const { s, a, b } = alliance()
    const called = run(relate(relate(s, b, a), b, s.playerId), { type: 'declareWar', empireId: b, target: a })
    const loaded = deserializeGame(serializeGame(called))!
    expect(allied(loaded, s.playerId, a)).toBe(true)
    expect(loaded.proposals.find((p) => p.kind === 'joinWar')?.against).toBe(b)
  })
})
