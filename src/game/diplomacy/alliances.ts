// Alliances (stage 4 of docs/DIPLOMACY.md): a pact between two empires that trade. Allies share
// sight (visibility.ts), are called to arms when someone declares war on one of them, can't declare
// war on each other. There is no allied victory: when only allies are left, they part (endgame.ts). A computer ally joins a war at once; a human is
// always asked. Locked in campaign missions. Who is allied with whom is a pure lookup in
// relations.ts (`allied`, `alliesOf`).
import { ALLIANCE } from '../data/diplomacy'
import { TICKS_PER_DAY } from '../data/time'
import { logEvent } from '../state'
import type { EmpireId, GameMessage, GameState, Proposal } from '../types'
import { attitudeOf } from './attitude'
import { diplomaticTarget, offerToPlayer, withRelation } from './diplomacy'
import { allied, alliesOf, pairKey, relationOf } from './relations'

const err = (key: string): GameMessage => ({ key: `error.${key}` })

/**
 * Alliances are locked in every campaign mission (they would break its story): the same answer as
 * `alliancesLocked(state)`, without importing the campaign (which imports diplomacy).
 */
export const alliancesLocked = (state: Pick<GameState, 'campaign'>): boolean => state.campaign !== undefined

export function validateProposeAlliance(state: GameState, empireId: EmpireId, target: EmpireId): GameMessage | null {
  if (alliancesLocked(state)) return err('locked')
  const problem = diplomaticTarget(state, empireId, target)
  if (problem) return problem
  const relation = relationOf(state, empireId, target)!
  if (relation.status !== 'peace') return err('notAtPeace')
  if (relation.alliance) return err('alreadyAllied')
  // The end of the game (endgame.ts): never again.
  if (relation.endgameSince != null) return err('onlyOneCanRule')
  if (!relation.trade) return err('needsTrade')
  if (state.proposals.some((p) => p.from === empireId && p.to === target && p.kind === 'alliance')) return err('proposalPending')
  return null
}

export function validateEndAlliance(state: GameState, empireId: EmpireId, target: EmpireId): GameMessage | null {
  const problem = diplomaticTarget(state, empireId, target)
  if (problem) return problem
  return allied(state, empireId, target) ? null : err('notAllied')
}

/**
 * A computer rival allies with an empire it trades with and likes warmly, unless that empire is at war
 * with one of its allies (it would have to fight a friend).
 */
export function acceptsAlliance(state: GameState, ai: EmpireId, proposer: EmpireId): boolean {
  const relation = relationOf(state, ai, proposer)
  if (relation?.status !== 'peace' || !relation.trade || relation.alliance || relation.endgameSince != null || alliancesLocked(state)) return false
  if (alliesOf(state, ai).some((ally) => relationOf(state, ally, proposer)?.status === 'war')) return false
  return attitudeOf(state, ai, proposer).attitude >= ALLIANCE.accept
}

function formAlliance(state: GameState, a: EmpireId, b: EmpireId): GameState {
  const s = withRelation(state, a, b, { alliance: true })
  const cleared = { ...s, proposals: s.proposals.filter((p) => !(p.kind === 'alliance' && pairKey(p.from, p.to) === pairKey(a, b))) }
  return logEvent(logEvent(cleared, a, { key: 'log.allianceFormed', params: { empire: b } }), b, { key: 'log.allianceFormed', params: { empire: a } })
}

/** An offer of an alliance: a computer rival answers at once, a human gets a proposal. */
export function proposeAlliance(state: GameState, empireId: EmpireId, target: EmpireId): GameState {
  const s = withRelation(state, empireId, target, { lastProposal: state.tick })
  if (s.empires[target].isPlayer) return offerToPlayer(s, empireId, target, 'alliance')
  if (acceptsAlliance(s, target, empireId)) return formAlliance(s, empireId, target)
  return logEvent(s, empireId, { key: 'log.allianceRefused', params: { empire: target } })
}

/**
 * Ends the alliance: the other side holds it against `by` for a while, and a truce follows, so the end
 * of an alliance can't be an ambush. Any call to arms between them lapses.
 */
export function endAlliance(state: GameState, by: EmpireId, other: EmpireId): GameState {
  const relation = relationOf(state, by, other)!
  const truceUntil = Math.max(relation.truceUntil ?? 0, state.tick + ALLIANCE.truceDays * TICKS_PER_DAY)
  const s = withRelation(state, by, other, { alliance: false, allianceEnded: { by, tick: state.tick }, truceUntil })
  const cleared = {
    ...s,
    proposals: s.proposals.filter((p) => !((p.kind === 'alliance' || p.kind === 'joinWar') && pairKey(p.from, p.to) === pairKey(by, other))),
  }
  return logEvent(logEvent(cleared, by, { key: 'log.allianceEnded', params: { empire: other } }), other, { key: 'log.allianceEnded', params: { empire: by } })
}

/**
 * `joiner` goes to war with `aggressor`, at the side of its ally `ally` (who was attacked). Not a
 * declaration of its own: it calls no one else's allies, so wars don't cascade, and it breaks no treaty.
 */
function joinWar(state: GameState, joiner: EmpireId, aggressor: EmpireId, ally: EmpireId): GameState {
  let s = withRelation(state, joiner, aggressor, { status: 'war', since: state.tick, truceUntil: null, captured: {}, treaty: false, declaredBy: joiner, trade: false })
  const params = { empire: joiner, ally, target: aggressor }
  for (const id of new Set([joiner, aggressor, ally])) s = logEvent(s, id, { key: 'log.allyJoinedWar', params })
  return s
}

/** Whether `ally` can join a war on `aggressor` now: not allied with it too, not already at war, no truce. */
function canJoin(state: GameState, ally: EmpireId, aggressor: EmpireId): boolean {
  if (allied(state, ally, aggressor)) return false
  const relation = relationOf(state, ally, aggressor)
  if (relation?.status === 'war') return false
  return relation?.truceUntil == null || state.tick >= relation.truceUntil
}

/**
 * `aggressor` has declared war on `victim`: each of the victim's allies is called to arms. A computer
 * ally joins at once (if it can); a human is asked (a `joinWar` proposal).
 */
export function callToArms(state: GameState, aggressor: EmpireId, victim: EmpireId): GameState {
  let s = state
  for (const ally of alliesOf(state, victim)) {
    if (ally === aggressor || !canJoin(s, ally, aggressor)) continue
    s = s.empires[ally].isPlayer ? offerToPlayer(s, victim, ally, 'joinWar', aggressor) : joinWar(s, ally, aggressor, victim)
  }
  return s
}

/** A call to arms refused (or left to lapse): the one who was called ends the alliance. */
export function refuseCallToArms(state: GameState, proposal: Proposal): GameState {
  const s = logEvent(state, proposal.from, { key: 'log.callRefused', params: { empire: proposal.to, target: proposal.against! } })
  return allied(s, proposal.from, proposal.to) ? endAlliance(s, proposal.to, proposal.from) : s
}

/** The answer to an alliance offer or a call to arms (already taken out of the proposals). */
export function answerAllianceProposal(state: GameState, proposal: Proposal, accept: boolean): GameState {
  if (proposal.kind === 'alliance') {
    const relation = relationOf(state, proposal.from, proposal.to)
    if (accept && relation?.status === 'peace' && relation.trade && !relation.alliance && !alliancesLocked(state)) return formAlliance(state, proposal.from, proposal.to)
    return logEvent(state, proposal.from, { key: 'log.allianceRefused', params: { empire: proposal.to } })
  }
  const against = proposal.against!
  const stillAtWar = relationOf(state, proposal.from, against)?.status === 'war'
  if (accept && stillAtWar && allied(state, proposal.from, proposal.to) && canJoin(state, proposal.to, against)) return joinWar(state, proposal.to, against, proposal.from)
  // Refused, or there is nothing to join any more (then the alliance stands).
  return accept || !stillAtWar ? state : refuseCallToArms(state, proposal)
}
