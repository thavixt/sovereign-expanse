// What a colony should build next, and the colonies that build on their own. The computer
// rivals use chooseBuilding for all their colonies; a colony of anyone's with a build mode of
// 'economy' or 'defense' (Colony.buildMode, the player's choice) gets one building at a time
// from it too, every day its construction queue is empty (dailyAutoBuild).
import { AI_ALLOYS_PER_CREDIT, AI_BATTERIES_WHEN_THREATENED, AI_MIN_INCOME, AI_RUSH_CREDITS, AI_SHIPYARDS, AI_SHIPYARDS_RICH, AI_THREAT_RANGE } from '../data/ai'
import { ADJACENCY, BUILDINGS } from '../data/buildings'
import { AUTO_BUILD } from '../data/economy'
import { applyCommand } from '../commands'
import { atWar } from '../diplomacy/relations'
import { systemsInRange } from '../galaxy/graph'
import { siteAt } from '../megaprojects/sites'
import { coloniesOf, fleetAttack } from '../state'
import type { BuildingType, BuildMode, Empire, EmpireId, GameState, Planet, SystemId } from '../types'
import { colonyReport, empireReport, neighbourTiles } from './economy'
import { funds, fundsChange, paysInAlloys, priceFor } from './money'

/** What the choice is based on: the empire, its colonies, and its colony systems with an enemy force near. */
export interface BuildView {
  state: GameState
  empire: Empire
  colonies: Planet[]
  threatened: Set<SystemId>
}

/** Whose priorities: a computer rival's ('ai', which also builds Shipyards), or a build mode's. */
export type BuildFocus = 'ai' | Exclude<BuildMode, 'manual'>

/** What one colony should build next, or null to wait. */
export function chooseBuilding(view: BuildView, planet: Planet, focus: BuildFocus = 'ai'): BuildingType | null {
  const { state, empire } = view
  const report = colonyReport(state, planet)
  const income = empireReport(state, empire.id)
  const colony = planet.colony!
  const count = (b: BuildingType) =>
    planet.surface.filter((t) => t.building === b).length + colony.construction.filter((o) => o.building === b).length
  const queuedJobs = colony.construction.filter((o) => o.building !== 'turret' && BUILDINGS[o.building].workers > 0).length
  const freeWorkers = report.workers - report.jobs - queuedJobs

  // A megaproject draws attackers.
  const threatened = view.threatened.has(planet.systemId) || siteAt(state, planet.id) !== undefined
  if (threatened && count('defenseBattery') < AI_BATTERIES_WHEN_THREATENED) return 'defenseBattery'
  // Defense mode: batteries first, whether or not an enemy is near (while there are hands for them).
  if (focus === 'defense' && count('defenseBattery') < AUTO_BUILD.defenseBatteries && freeWorkers > 0) return 'defenseBattery'
  // Unrest (low morale): a Defense Battery cheers people up, room to grow even more.
  if (colony.unrest > 0) {
    if (count('defenseBattery') === 0) return 'defenseBattery'
    if (report.moraleFactors.some((f) => f.reason === 'crowded')) return 'habitatDome'
  }
  if (fundsChange(empire, income) < AI_MIN_INCOME) return 'tradeHub'
  if (freeWorkers <= 0) return colony.population >= report.housing - 0.5 ? 'habitatDome' : null
  const colonies = view.colonies.length
  if (income.research < colonies) return 'researchLab'
  const stock = state.empires[empire.id]
  // More Shipyards, at sizeable colonies, once the empire has grown (computer rivals only:
  // for the player, where ships are built is a choice of their own).
  if (focus === 'ai') {
    const shipyards = view.colonies.reduce((n, p) => {
      const c = state.planets[p.id]
      return n + c.surface.filter((t) => t.building === 'shipyard').length + (c.colony?.construction.filter((o) => o.building === 'shipyard').length ?? 0)
    }, 0)
    // A rich empire builds more of them, to turn its treasury into ships faster.
    const maxShipyards = funds(stock) >= AI_RUSH_CREDITS ? AI_SHIPYARDS_RICH : AI_SHIPYARDS
    if (shipyards < maxShipyards && colonies >= 3 && colony.population >= 4 && count('shipyard') === 0) return 'shipyard'
  }
  // Credits pay for almost everything (and all upkeep), alloys only for the build itself:
  // keep alloys from piling up while credits run short.
  const short = (credits: number, alloys: number) => credits < alloys * AI_ALLOYS_PER_CREDIT
  if (!paysInAlloys(stock) && (short(income.credits, income.alloys) || short(stock.credits, stock.alloys))) return 'tradeHub'
  if (income.research < 2 * colonies) return 'researchLab'
  return 'mine'
}

/** A free tile for the building: ore for mines, plain for the rest (either if that's all there is), next to a neighbour that gives it a bonus if possible. */
export function freeTile(planet: Planet, building: BuildingType): number | null {
  const queued = new Set(planet.colony!.construction.map((o) => o.tile))
  const rule = ADJACENCY[building]
  const bonus = (i: number) => rule !== null && neighbourTiles(planet, i).some((n) => planet.surface[n].building === rule.next)
  // A free tile of that terrain, preferably one where the building gets its adjacency bonus.
  const free = (terrain: 'plain' | 'ore') => {
    const tiles = planet.surface.flatMap((t, i) => (t.terrain === terrain && !t.building && !queued.has(i) ? [i] : []))
    return tiles.find(bonus) ?? tiles[0] ?? -1
  }
  const first = building === 'mine' ? free('ore') : free('plain')
  if (first >= 0) return first
  const other = building === 'mine' ? free('plain') : free('ore')
  return other >= 0 ? other : null
}

/**
 * The empire's colony systems with an armed enemy within AI_THREAT_RANGE lanes, as it sees them
 * now (the player keeps no memory of enemies, unlike the AI).
 */
export function threatenedNow(state: GameState, empireId: EmpireId): Set<SystemId> {
  const empire = state.empires[empireId]
  const seen = Object.values(state.fleets)
    .filter((f) => f.owner !== empireId && empire.knowledge[f.systemId] === 'visible' && fleetAttack(f) > 0 && atWar(state, empireId, f.owner))
    .map((f) => f.systemId)
  const near = systemsInRange(state, seen, AI_THREAT_RANGE)
  return new Set(coloniesOf(state, empireId).map((p) => p.systemId).filter((id) => near.has(id)))
}

/** It keeps AUTO_BUILD's reserve after paying (an empire paying in alloys keeps only the alloys). */
function affordable(state: GameState, empireId: EmpireId, building: BuildingType): boolean {
  const empire = state.empires[empireId]
  const price = priceFor(empire, BUILDINGS[building])
  return (paysInAlloys(empire) || empire.credits - price.credits >= AUTO_BUILD.reserveCredits) && empire.alloys - price.alloys >= AUTO_BUILD.reserveAlloys
}

/** Daily: each colony with a build mode and an empty construction queue starts one building, if its empire can spare the price. */
export function dailyAutoBuild(state: GameState): GameState {
  let s = state
  const views = new Map<EmpireId, BuildView>()
  for (const planet of Object.values(state.planets)) {
    const mode = planet.colony?.buildMode
    if (!mode || mode === 'manual' || planet.colony!.construction.length > 0) continue
    const owner = planet.colony!.owner
    if (s.empires[owner].eliminatedAt !== null) continue
    let view = views.get(owner)
    if (!view) {
      view = { state: s, empire: s.empires[owner], colonies: coloniesOf(s, owner), threatened: threatenedNow(s, owner) }
      views.set(owner, view)
    }
    const current = { ...view, state: s, empire: s.empires[owner] }
    const building = chooseBuilding(current, s.planets[planet.id], mode)
    if (!building || !affordable(s, owner, building)) continue
    const tile = freeTile(s.planets[planet.id], building)
    if (tile === null) continue
    s = applyCommand(s, { type: 'build', empireId: owner, planetId: planet.id, tile, building })
  }
  return s
}
