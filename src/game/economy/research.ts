// Research: one project at a time per empire, fed daily by its Research Labs, and paid for in
// credits and alloys when a tech first becomes the project. What finished techs do is in modifiers.ts.
import { ATOMIC_BOMBS } from '../data/ships'
import { RESEARCH_PRICE, TECH_EFFECTS, TECHS } from '../data/techs'
import { cantPay, charge, priceFor, type Price } from './money'
import { hasTech, modifiersOf } from './modifiers'
import { logEvent } from '../state'
import type { Empire, EmpireId, GameState, TechId } from '../types'

export type ResearchBlocker = 'unknownTech' | 'techResearched' | 'techLocked' | 'otherSpecies'

/** Why the empire can't research `tech` now (an error code), or null if it can. */
export function researchBlocker(empire: Empire, tech: TechId): ResearchBlocker | null {
  const def = TECHS[tech]
  if (!def) return 'unknownTech'
  // A species' own techs are for that species only.
  if (def.species && def.species !== empire.species) return 'otherSpecies'
  if (hasTech(empire, tech)) return 'techResearched'
  if (def.requires && !hasTech(empire, def.requires)) return 'techLocked'
  return null
}

/**
 * What researching `tech` takes: its prerequisites the empire doesn't have yet, the deepest
 * first, then the tech itself ([] if it is already researched).
 */
export function researchPath(empire: Empire, tech: TechId): TechId[] {
  const path: TechId[] = []
  for (let t: TechId | null = tech; t && !hasTech(empire, t); t = TECHS[t].requires) path.unshift(t)
  return path
}

/** Already paid for: it has an entry in the empire's research progress (started before, or stolen). */
export const researchPaid = (empire: Empire, tech: TechId): boolean => empire.researchProgress[tech] !== undefined

/** What starting `tech` costs the empire (RESEARCH_PRICE × its research cost), paid once. */
export function researchPrice(empire: Pick<Empire, 'techs' | 'machines' | 'species'>, tech: TechId): Price {
  const { cost, branch } = TECHS[tech]
  const share = RESEARCH_PRICE[branch]
  return priceFor(empire, { credits: cost * share.credits, alloys: cost * share.alloys })
}

/** What the empire still has to pay to start `tech`: nothing if it is paid already. */
export const priceToStart = (empire: Empire, tech: TechId): Price => (researchPaid(empire, tech) ? { credits: 0, alloys: 0 } : researchPrice(empire, tech))

/** Why the empire can't pay to start `tech` now, or null if it can (or needn't). */
export const cantStart = (empire: Empire, tech: TechId) => cantPay(empire, priceToStart(empire, tech))

const withEmpire = (state: GameState, empire: Empire): GameState => ({ ...state, empires: { ...state.empires, [empire.id]: empire } })

/** Makes `tech` the project, paying for it if it isn't paid yet (the caller checks it can). */
function begin(state: GameState, empireId: EmpireId, tech: TechId): GameState {
  const empire = state.empires[empireId]
  const paid = researchPaid(empire, tech) ? state : charge(state, empireId, researchPrice(empire, tech))
  const e = paid.empires[empireId]
  return withEmpire(paid, {
    ...e,
    researching: tech,
    researchQueue: e.researchQueue.filter((t) => t !== tech),
    researchProgress: { ...e.researchProgress, [tech]: researchProgress(e, tech) },
  })
}

/**
 * Starts the first queued tech that can be researched now (prerequisites come first in the queue),
 * paying for it. One the empire can't pay for yet becomes the project unpaid: it waits, taking no
 * points, and the daily update pays for it once it can (`payWaitingResearch`).
 */
function startNext(state: GameState, empireId: EmpireId): GameState {
  const empire = { ...state.empires[empireId], researching: null }
  const tech = empire.researchQueue.find((t) => researchBlocker(empire, t) === null)
  const idle = withEmpire(state, empire)
  if (!tech) return idle
  if (!cantStart(empire, tech)) return begin(idle, empireId, tech)
  return withEmpire(idle, { ...empire, researching: tech, researchQueue: empire.researchQueue.filter((t) => t !== tech) })
}

/** The project, if it came from the queue and waits for the money to start. */
export function waitingResearch(empire: Empire): TechId | null {
  return empire.researching && !researchPaid(empire, empire.researching) ? empire.researching : null
}

/** Daily, before the day's points: a project waiting for the money starts once the empire can pay. */
export function payWaitingResearch(state: GameState, empireId: EmpireId): GameState {
  const empire = state.empires[empireId]
  const tech = waitingResearch(empire)
  return tech && !cantStart(empire, tech) ? begin(state, empireId, tech) : state
}

/** Makes `tech` the current project (null: none), paying for it if new. The queue stays, without that tech. */
export function setResearch(state: GameState, empireId: EmpireId, tech: TechId | null): GameState {
  if (tech) return begin(state, empireId, tech)
  return withEmpire(state, { ...state.empires[empireId], researching: null })
}

/**
 * Adds `tech` to the end of the queue, after its prerequisites that are neither researched
 * nor planned. With no current project, the first of them starts at once.
 */
export function queueResearch(state: GameState, empireId: EmpireId, tech: TechId): GameState {
  const empire = state.empires[empireId]
  const planned = new Set<TechId | null>([empire.researching, ...empire.researchQueue])
  const queued = { ...empire, researchQueue: [...empire.researchQueue, ...researchPath(empire, tech).filter((t) => !planned.has(t))] }
  const s = withEmpire(state, queued)
  return queued.researching ? s : startNext(s, empireId)
}

/** Takes `tech` out of the queue, together with the queued techs that need it. */
export function unqueueResearch(state: GameState, empireId: EmpireId, tech: TechId): GameState {
  const empire = state.empires[empireId]
  const researchQueue = empire.researchQueue.filter((t) => !researchPath(empire, t).includes(tech))
  return withEmpire(state, { ...empire, researchQueue })
}

/** Points the empire has put into a tech so far (kept when it switches projects). */
export const researchProgress = (empire: Empire, tech: TechId): number => empire.researchProgress[tech] ?? 0

/** Days until the current project is done at `perDay` points a day, or null if never. */
export function researchDaysLeft(empire: Empire, perDay: number): number | null {
  if (!empire.researching || perDay <= 0) return null
  return Math.ceil((TECHS[empire.researching].cost - researchProgress(empire, empire.researching)) / perDay)
}

/**
 * Adds a day's research points to the empire's current project and finishes it when the
 * points reach its cost; the next tech in its queue then becomes the project. Points made
 * with no project selected are lost, as is any surplus beyond a finished project's cost. A finished tech applies at once; Hardened Hulls also
 * strengthens the empire's existing ships.
 */
export function addResearch(state: GameState, empireId: EmpireId, points: number): GameState {
  const empire = state.empires[empireId]
  const tech = empire.researching
  // A project not paid for yet takes no points.
  if (!tech || points <= 0 || !researchPaid(empire, tech)) return state
  const progress = researchProgress(empire, tech) + points
  if (progress < TECHS[tech].cost) {
    const updated = { ...empire, researchProgress: { ...empire.researchProgress, [tech]: progress } }
    return { ...state, empires: { ...state.empires, [empireId]: updated } }
  }

  const remaining = { ...empire.researchProgress }
  delete remaining[tech]
  let s = startNext(withEmpire(state, { ...empire, techs: [...empire.techs, tech], researchProgress: remaining }), empireId)
  // Tidal Archives: part of what was learnt carries over to the next project.
  const next = s.empires[empireId]
  const carried = modifiersOf(next).archiveShare * TECHS[tech].cost
  if (carried > 0 && next.researching) {
    const target = next.researching
    const progress = Math.min(TECHS[target].cost - 1, researchProgress(next, target) + carried)
    s = withEmpire(s, { ...next, researchProgress: { ...next.researchProgress, [target]: progress } })
  }
  // Atomic Bomb research gives the bombs themselves.
  if (tech === 'atomicBomb') {
    const e = s.empires[empireId]
    s = { ...s, empires: { ...s.empires, [empireId]: { ...e, atomicBombs: e.atomicBombs + ATOMIC_BOMBS } } }
  }
  // Hull techs also strengthen the ships already built.
  const hullGain =
    tech === 'hardenedHulls' ? TECH_EFFECTS.hullMultiplier : tech === 'compositeArmor' ? TECH_EFFECTS.armorMultiplier : tech === 'crystalHulls' ? TECH_EFFECTS.crystalHullMultiplier : 1
  if (hullGain !== 1) {
    const fleets = { ...s.fleets }
    for (const fleet of Object.values(fleets)) {
      if (fleet.owner !== empireId) continue
      fleets[fleet.id] = { ...fleet, ships: fleet.ships.map((ship) => ({ ...ship, hull: ship.hull * hullGain })) }
    }
    s = { ...s, fleets }
  }
  return logEvent(s, empireId, { key: 'log.techResearched', params: { tech } })
}
