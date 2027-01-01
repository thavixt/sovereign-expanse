// AI decisions about research, buildings and ships.
import { difficultyOf } from '../players'
import {
  AI_AGGRESSION,
  AI_BASES,
  AI_CREDITS_PER_EXTRA_WARSHIP,
  AI_ALLOY_RESERVE,
  AI_CREDIT_RESERVE,
  AI_DEBT_DAYS,
  AI_DEVELOP_RESERVE,
  AI_MERCHANT_ALLOYS,
  AI_MAX_COLONIES,
  AI_MIN_INCOME,
  AI_RESEARCH_ORDER,
  AI_RESEARCH_RESERVE,
  AI_RUSH_CREDITS,
  AI_RUSH_RESERVE,
  AI_SCOUTS,
  AI_SHIP_QUEUE,
  AI_SHIP_QUEUE_RICH,
  AI_TAXES,
  AI_TURRETS_PER_BUILDING,
  AI_TURRETS_PER_BUILDING_SHARE,
  AI_BATTERIES_WHEN_THREATENED,
  AI_WARSHIP_MIX,
} from '../data/ai'
import { BUILDINGS } from '../data/buildings'
import { DEFENDERS_PER_POP } from '../data/combat'
import { isStationary, SHIPS } from '../data/ships'
import { basesAt } from '../fleets/bases'
import { REPEATABLE_TECHS, TECHS } from '../data/techs'
import { colonyReport, empireReport, rushCost } from '../economy/economy'
import { developmentCost, developmentOf } from '../economy/development'
import { taxRateOf } from '../economy/taxes'
import { hasTurret, turretCount } from '../economy/turrets'
import { TURRET } from '../data/buildings'
import { validateCommand } from '../commands'
import { DEVELOPMENT } from '../data/economy'
import { isBesieged } from '../state'
import { offerOf } from '../events/merchants'
import { dailyCost, funds, fundsChange, paysInAlloys, priceFor } from '../economy/money'
import { hasTech, modifiersOf, shipUpkeep } from '../economy/modifiers'
import { priceToStart, researchBlocker, techCost } from '../economy/research'
import type { Empire, GameState, Planet, ShipType, TaxRate, TechId } from '../types'
import { act, canBombardTarget, colonyTargets, contextFor, frontier, type AiContext } from './context'
import { chooseBuilding, freeTile } from '../economy/autoBuild'
import { isWarship } from './strength'

export function canAfford(ctx: AiContext, cost: { credits: number; alloys: number }): boolean {
  const empire = ctx.state.empires[ctx.empire.id]
  const price = priceFor(empire, cost)
  return (paysInAlloys(empire) || empire.credits - price.credits >= AI_CREDIT_RESERVE) && empire.alloys - price.alloys >= AI_ALLOY_RESERVE
}

/** The repeatable whose next level costs least (docs/RESEARCH.md), among those it can research. */
function cheapestRepeatable(empire: Empire): TechId | undefined {
  const open = Object.values(REPEATABLE_TECHS).filter(({ id }) => researchBlocker(empire, id) === null)
  return open.sort((a, b) => techCost(empire, a.id) - techCost(empire, b.id))[0]?.id
}

/**
 * Have a research project: the first available one in AI_RESEARCH_ORDER, then the cheapest repeatable,
 * once it has labs making points and can pay for it while keeping AI_RESEARCH_RESERVE (else it waits,
 * and tries again daily). A repeatable goes on by itself, level after level, so while it researches one
 * it looks again: a tech of its order that has opened, or a repeatable that has become cheaper.
 */
export function planResearch(ctx: AiContext): GameState {
  const empire = ctx.state.empires[ctx.empire.id]
  const current = empire.researching
  if ((current && !TECHS[current].repeatable) || empireReport(ctx.state, empire.id).research <= 0) return ctx.state
  const tech = AI_RESEARCH_ORDER.find((t) => researchBlocker(empire, t) === null) ?? cheapestRepeatable(empire)
  if (!tech || tech === current) return ctx.state
  const price = priceToStart(empire, tech)
  const keeps = (paysInAlloys(empire) || empire.credits - price.credits >= AI_RESEARCH_RESERVE.credits) && empire.alloys - price.alloys >= AI_RESEARCH_RESERVE.alloys
  return keeps ? act(ctx.state, { type: 'setResearch', empireId: empire.id, tech }) : ctx.state
}

/** Each colony with an empty construction queue starts one building, if it can afford it. */
export function planConstruction(ctx: AiContext): GameState {
  let s = ctx.state
  for (const planet of ctx.colonies) {
    const current = s.planets[planet.id]
    if (!current.colony || current.colony.construction.length > 0) continue
    const building = chooseBuilding({ ...ctx, state: s }, current)
    if (!building || !canAfford({ ...ctx, state: s }, BUILDINGS[building])) continue
    const tile = freeTile(current, building)
    if (tile === null) continue
    s = act(s, { type: 'build', empireId: ctx.empire.id, planetId: planet.id, tile, building })
  }
  return s
}

/** The most defense turrets the AI puts up at a colony with this many buildings (AI_TURRETS_PER_BUILDING_SHARE each). */
export const aiTurretCap = (buildings: number): number => Math.floor(buildings * AI_TURRETS_PER_BUILDING_SHARE)

/**
 * Defense turrets at a threatened colony, once its Fortresses are up and nothing else is queued: one a turn, up to
 * aiTurretCap of its buildings, on the buildings nearest the surface's left and right edges (invaders land on one of them),
 * each up to AI_TURRETS_PER_BUILDING.
 */
export function planTurrets(ctx: AiContext): GameState {
  let s = ctx.state
  if (!ctx.empire.techs.includes('defenseTurrets')) return s
  for (const { id } of ctx.colonies) {
    const planet = s.planets[id]
    if (!planet.colony || planet.colony.owner !== ctx.empire.id || !ctx.threatened.has(planet.systemId) || planet.colony.construction.length > 0) continue
    if (planet.surface.filter((t) => t.building === 'defenseBattery').length < AI_BATTERIES_WHEN_THREATENED) continue
    if (planet.surface.reduce((n, t) => n + turretCount(t), 0) >= aiTurretCap(planet.surface.filter((t) => t.building).length)) continue
    if (!canAfford({ ...ctx, state: s }, TURRET)) break
    const side = Math.round(Math.sqrt(planet.surface.length))
    const edge = (i: number) => Math.min(i % side, side - 1 - (i % side))
    // The outermost building with room for one, finishing one building's pair before starting the next.
    const tile = planet.surface
      .map((t, i) => ({ t, i }))
      .filter(({ t }) => t.building && t.building !== 'defenseBattery' && turretCount(t) < AI_TURRETS_PER_BUILDING)
      .sort((a, b) => edge(a.i) - edge(b.i) || turretCount(b.t) - turretCount(a.t) || a.i - b.i)[0]
    if (!tile) continue
    const corner = [0, 1, 2, 3].find((c) => !hasTurret(tile.t, c))!
    const order = { type: 'buildTurret' as const, empireId: ctx.empire.id, planetId: id, tile: tile.i, corner }
    if (validateCommand(s, order) === null) s = act(s, order)
  }
  return s
}

/** Troop Transports needed to take the target colony as last seen (with one to spare). */
export function transportsNeeded(ctx: AiContext): number {
  const target = ctx.memory.target && ctx.memory.colonies[ctx.memory.target]
  if (!target || canBombardTarget(ctx)) return 0
  return Math.ceil(((target.defenders ?? target.population * DEFENDERS_PER_POP) + 1) / modifiersOf(ctx.empire).troopsPerTransport) + 1
}

/** Warships it may have at most, for its difficulty and size. */
export const warshipCap = (ctx: AiContext): number => {
  const a = AI_AGGRESSION[difficultyOf(ctx.state, ctx.empire.id)]
  // Money in hand buys more: a war chest is no use unspent (upkeep is the only limit).
  const extra = Math.floor(Math.max(0, funds(ctx.empire)) / AI_CREDITS_PER_EXTRA_WARSHIP)
  return a.warships + a.warshipsPerColony * ctx.colonies.length + extra
}

/**
 * The warship to build next: of the types it can build and afford, the one furthest below its
 * share of the fleet (AI_WARSHIP_MIX). Frigates, which need no research, are the fallback.
 */
function chooseWarship(ctx: AiContext, counts: Partial<Record<ShipType, number>>): ShipType {
  const types = (Object.keys(AI_WARSHIP_MIX) as ShipType[]).filter((type) => {
    const tech = SHIPS[type].requires
    return (!tech || hasTech(ctx.empire, tech)) && canAfford(ctx, SHIPS[type])
  })
  const total = types.reduce((n, type) => n + (counts[type] ?? 0), 0)
  const weights = types.reduce((n, type) => n + AI_WARSHIP_MIX[type]!, 0)
  // How far below its share each type is (ties: the order of AI_WARSHIP_MIX).
  const gap = (type: ShipType) => (AI_WARSHIP_MIX[type]! / weights) * (total + 1) - (counts[type] ?? 0)
  return types.reduce<ShipType | null>((best, type) => (best === null || gap(type) > gap(best) ? type : best), null) ?? 'frigate'
}

/** What a shipyard with an empty queue should build next, or null. */
function chooseShip(ctx: AiContext): ShipType | null {
  const { state, empire } = ctx
  const counts: Partial<Record<ShipType, number>> = {}
  for (const fleet of Object.values(state.fleets)) {
    if (fleet.owner === empire.id) for (const ship of fleet.ships) counts[ship.type] = (counts[ship.type] ?? 0) + 1
  }
  for (const p of ctx.colonies) for (const o of state.planets[p.id].colony!.shipQueue) counts[o.ship] = (counts[o.ship] ?? 0) + 1
  // Space bases guard their planet: they don't escort or attack, so they aren't counted as warships here.
  const warships = (Object.keys(counts) as ShipType[]).reduce((n, type) => n + (isWarship(type) && !isStationary(type) ? counts[type]! : 0), 0)
  const income = fundsChange(empire, empireReport(state, empire.id))
  const warship = chooseWarship(ctx, counts)
  const canPayUpkeep = income - shipUpkeep(warship, empire) >= AI_MIN_INCOME / 2

  if (ctx.threatened.size > 0 && warships < warshipCap(ctx) && canPayUpkeep) return warship
  if ((counts.scout ?? 0) < AI_SCOUTS && frontier(ctx).length > 0) return 'scout'
  // Troops for the attack come before more colonies, once there are warships to escort them.
  const escorted = warships >= AI_AGGRESSION[difficultyOf(state, empire.id)].minAttackShips
  if (escorted && (counts.troopTransport ?? 0) < transportsNeeded(ctx)) return 'troopTransport'
  const colonyShips = counts.colonyShip ?? 0
  if (colonyShips === 0 && ctx.colonies.length < AI_MAX_COLONIES && colonyTargets(ctx).length > 0) return 'colonyShip'
  if (warships < warshipCap(ctx) && canPayUpkeep) return warship
  return null
}

/**
 * How many space bases it wants at a colony: AI_BASES where an enemy is near, one at a rich capital,
 * none without the tech or the upkeep to spare.
 */
function basesWanted(ctx: AiContext, planet: Planet): number {
  const { empire } = ctx
  const requires = SHIPS.spaceBase.requires
  if (requires && !empire.techs.includes(requires)) return 0
  if (fundsChange(empire, empireReport(ctx.state, empire.id)) - shipUpkeep('spaceBase', empire) < AI_MIN_INCOME) return 0
  if (ctx.threatened.has(planet.systemId)) return AI_BASES.threatened
  return planet.systemId === ctx.capital && funds(empire) >= AI_RUSH_CREDITS ? AI_BASES.capital : 0
}

/** Each Shipyard keeps up to AI_SHIP_QUEUE ships queued (more when rich), as far as it can afford; a space base first where one is wanted. */
export function planShipyards(ctx: AiContext): GameState {
  let s = ctx.state
  const queued = funds(ctx.empire) >= AI_RUSH_CREDITS ? AI_SHIP_QUEUE_RICH : AI_SHIP_QUEUE
  for (const planet of ctx.colonies) {
    if (!s.planets[planet.id].surface.some((t) => t.building === 'shipyard')) continue
    const here = s.planets[planet.id]
    const baseQueued = here.colony!.shipQueue.some((o) => isStationary(o.ship))
    if (!baseQueued && basesAt(s, here) < basesWanted({ ...ctx, state: s }, here) && canAfford({ ...ctx, state: s }, SHIPS.spaceBase)) {
      s = act(s, { type: 'buildShip', empireId: ctx.empire.id, planetId: planet.id, ship: 'spaceBase' })
    }
    while ((s.planets[planet.id].colony?.shipQueue.length ?? queued) < queued) {
      const ship = chooseShip(contextFor(s, ctx.empire.id))
      if (!ship || !canAfford({ ...ctx, state: s }, SHIPS[ship])) break
      const next = act(s, { type: 'buildShip', empireId: ctx.empire.id, planetId: planet.id, ship })
      if (next === s) break
      s = next
    }
  }
  return s
}

/** For tests and tuning: how many warships an empire has. */
export const warshipCount = (state: GameState, empireId: string): number =>
  Object.values(state.fleets)
    .filter((f) => f.owner === empireId)
    .reduce((n, f) => n + f.ships.filter((s) => isWarship(s.type)).length, 0)


/** A merchant's deal is taken when it pays off: a ship while rich, alloys when short, selling them when piled up. Otherwise it lets the merchant leave. */
export function planOffers(ctx: AiContext): GameState {
  const offer = offerOf(ctx.state, ctx.empire.id)
  if (!offer) return ctx.state
  const empire = ctx.state.empires[ctx.empire.id]
  const { credits, alloys } = empire
  const take =
    offer.kind === 'ship'
      ? funds(empire) - offer.credits >= AI_RUSH_RESERVE
      : offer.kind === 'buyAlloys'
        ? alloys < AI_MERCHANT_ALLOYS.low && credits - offer.credits >= AI_CREDIT_RESERVE
        : alloys - offer.alloys >= AI_MERCHANT_ALLOYS.high
  return take ? act(ctx.state, { type: 'acceptOffer', empireId: ctx.empire.id, offerId: offer.id }) : ctx.state
}

/** A bankrupt AI disbands ships, those with the least attack for their upkeep first, until it earns enough to get out of debt. */
export function planDisband(ctx: AiContext): GameState {
  let s = ctx.state
  const empire = s.empires[ctx.empire.id]
  const debt = -funds(empire)
  if (debt <= 0) return s
  const upkeep = (type: ShipType) => fundsChange(empire, { credits: shipUpkeep(type, empire), alloys: dailyCost(empire, shipUpkeep(type, empire)) })
  let short = debt / AI_DEBT_DAYS - fundsChange(empire, empireReport(s, empire.id))
  const ships = Object.values(s.fleets)
    .filter((f) => f.owner === empire.id)
    .flatMap((f) => f.ships.map((ship) => ({ ship, fleetId: f.id })))
    .sort((a, b) => SHIPS[a.ship.type].attack / SHIPS[a.ship.type].upkeep - SHIPS[b.ship.type].attack / SHIPS[b.ship.type].upkeep || a.ship.id.localeCompare(b.ship.id))
  for (const { ship, fleetId } of ships) {
    if (short <= 0) break
    const next = act(s, { type: 'disbandShips', empireId: empire.id, fleetId, shipIds: [ship.id] })
    if (next === s) continue
    s = next
    short -= upkeep(ship.type)
  }
  return s
}

/** A rich AI rushes its shipyards' ships, then its construction, keeping AI_RUSH_RESERVE (every day, not just on its turns). */
/**
 * A rich empire develops a colony (one level a day): the least developed first, the one making the
 * most among them (its morale is worth the most there), as long as AI_DEVELOP_RESERVE is left.
 */
export function planDevelopment(ctx: AiContext): GameState {
  const s = ctx.state
  const output = (planet: Planet) => {
    const report = colonyReport(s, planet)
    return report.credits + report.alloys + report.research
  }
  const candidates = ctx.colonies
    .map((p) => s.planets[p.id])
    .filter((p) => p.colony?.owner === ctx.empire.id && developmentOf(p) < DEVELOPMENT.maxLevel && !isBesieged(s, p))
    .sort((a, b) => developmentOf(a) - developmentOf(b) || output(b) - output(a) || a.id.localeCompare(b.id))
  const next = candidates[0]
  if (!next || funds(s.empires[ctx.empire.id]) - developmentCost(developmentOf(next)) < AI_DEVELOP_RESERVE) return s
  return act(s, { type: 'develop', empireId: ctx.empire.id, planetId: next.id })
}

/** Sets each colony's tax rate by its treasury and unrest (AI_TAXES). Never harsh. */
export function planTaxes(ctx: AiContext): GameState {
  let s = ctx.state
  const id = ctx.empire.id
  const money = funds(s.empires[id])
  const report = empireReport(s, id)
  const losing = (paysInAlloys(s.empires[id]) ? report.alloys : report.credits) < 0
  for (const { id: planetId } of ctx.colonies) {
    const planet = s.planets[planetId]
    if (planet.colony?.owner !== id) continue
    const now = taxRateOf(planet)
    const rate: TaxRate =
      money >= AI_TAXES.festivalsOn || (now === 'festivals' && money >= AI_TAXES.festivalsOff)
        ? 'festivals'
        : planet.colony.unrest > 0
          ? money >= AI_RUSH_RESERVE ? 'festivals' : 'low'
          : (money < AI_TAXES.highBelow && losing) || (now === 'high' && money < AI_TAXES.highUntil)
            ? 'high'
            : 'normal'
    if (rate !== now) s = act(s, { type: 'setTaxRate', empireId: id, planetId, rate })
  }
  return s
}

export function planRush(ctx: AiContext): GameState {
  let s = ctx.state
  if (funds(s.empires[ctx.empire.id]) < AI_RUSH_CREDITS) return s
  for (const queue of ['ships', 'construction'] as const) {
    for (const planet of ctx.colonies) {
      const colony = s.planets[planet.id].colony
      const cost = colony && rushCost(colony, queue)
      if (!cost || funds(s.empires[ctx.empire.id]) - cost < AI_RUSH_RESERVE) continue
      s = act(s, { type: 'rush', empireId: ctx.empire.id, planetId: planet.id, queue })
    }
  }
  return s
}
