// Save-game format: versioned JSON of the whole GameState. Pure: storage lives in
// src/persistence.ts. Loading validates the structure and every id reference, so a damaged
// or outdated save is ignored rather than crashing the game later.
import { TEMPERAMENTS } from './data/diplomacy'
import { INTEL_LEVELS, SPY_FUNDINGS } from './data/espionage'
import { DEVELOPMENT } from './data/economy'
import { MAX_RIVALS_BY_SIZE, MIN_RIVALS, PLANET_NAME_MAX } from './data/empires'
import { MEGAPROJECT_IDS } from './data/megaprojects'
import { SPECIES_IDS } from './data/species'
import { MISSIONS } from './campaign/missions'
import { LARGE_SURFACE_SIDE, PLANET_SIZE_SIDE } from './data/planets'
import { TURRET } from './data/buildings'
import {
  BUILDING_TYPES,
  BUILD_MODES,
  TAX_LEVELS,
  PROPOSAL_KINDS,
  CAMPAIGN_LOCKS,
  DIFFICULTIES,
  EMPIRE_TITLES,
  GALAXY_SIZES,
  PLANET_SIZES,
  PLANET_TYPES,
  OFFER_KINDS,
  SHIP_TYPES,
  STAR_TYPES,
  SPACE_TERRAINS,
  TECH_IDS,
  TERRAINS,
  type GameState,
} from './types'

const OUTCOMES = ['victory', 'defeat', 'draw'] as const

/** Bump whenever GameState's shape changes; saves with another version are ignored. */
export const SAVE_VERSION = 23 // 23: several humans (GameOptions.players / aiDifficulties, Empire.difficulty, outcome.winner); 22: megaprojects (GameState.megaprojects / lostMegaprojects, Empire.machines / megaprojectFocus); 21: espionage stage 2 (Empire.counterIntel / alertUntil, SpyNetwork.warnedAt, Colony.agitatedUntil, Relation.incidents); 20: espionage (Empire.networks); 19: trade agreements and gifts (Relation.trade, tradeCancelled, gifts; trade proposals); 18: 18: diplomacy stage 2 (Relation history, Empire.temperament, GameState.proposals); 17: 17: GameState.relations, GameOptions.diplomacy; 16: GameState.rememberedOrders; 15: pirates (Empire.pirate, GameState.pirates); 14: GameState.offers; 13: Colony.unrest; 12: Colony.rallyPoint; 11: Empire.researchQueue; 10: pendingInvasions; 9: superweapons (Planet.ruin, Empire.superweaponsBuilt / atomicBombs); 8: laneBattles; 7: Colony.repeatShip; 2: combat; 3: Empire.eliminatedAt, GameState.outcome; 4: research; 5: AI memory; 6: pendingBattles

export function serializeGame(state: GameState): string {
  return JSON.stringify({ version: SAVE_VERSION, state })
}

/** Parses a saved game; null for missing, outdated or malformed data. */
export function deserializeGame(text: string | null): GameState | null {
  if (!text) return null
  try {
    const data: unknown = JSON.parse(text)
    if (!isObject(data) || data.version !== SAVE_VERSION) return null
    return isGameState(data.state) ? data.state : null
  } catch {
    return null
  }
}

type Obj = Record<string, unknown>
const isObject = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)
const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
/** The limits on rivals before they were lowered, by galaxy size: games started under them still load. */
const OLD_MAX_RIVALS_BY_SIZE = { tiny: 1, small: 3, medium: 4, large: 7, galactic: 10 } as const
/** The most rivals a saved game may have by galaxy size: the old limit or the current one, whichever is higher. */
const SAVED_MAX_RIVALS_BY_SIZE = Object.fromEntries(
  Object.entries(OLD_MAX_RIVALS_BY_SIZE).map(([size, old]) => [size, Math.max(old, MAX_RIVALS_BY_SIZE[size as keyof typeof MAX_RIVALS_BY_SIZE])]),
) as Record<keyof typeof OLD_MAX_RIVALS_BY_SIZE, number>

const isCount = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0
const isString = (v: unknown): v is string => typeof v === 'string'
const isOneOf = (values: readonly string[]) => (v: unknown) => typeof v === 'string' && values.includes(v)
const isArrayOf = (v: unknown, check: (x: unknown) => boolean): v is unknown[] => Array.isArray(v) && v.every(check)
/** A record whose values pass `check` and whose keys match each value's `id`. */
const isRecordOf = (v: unknown, check: (x: Obj) => boolean): v is Record<string, Obj> =>
  isObject(v) && Object.entries(v).every(([key, value]) => isObject(value) && value.id === key && check(value))

/** Full structural check of a GameState and every id reference in it (saves, and snapshots from the network). */
export function isGameState(s: unknown): s is GameState {
  if (!isObject(s)) return false
  const { options, systems, planets, empires, fleets } = s
  if (!isRecordOf(systems, () => true) || !isRecordOf(planets, () => true) || !isRecordOf(empires, () => true)) return false
  if (!isRecordOf(fleets, () => true)) return false

  const isSystemId = (v: unknown) => isString(v) && v in systems
  const isPlanetId = (v: unknown) => isString(v) && v in planets
  const isEmpireId = (v: unknown) => isString(v) && v in empires

  const validSeat = (seat: unknown) =>
    isObject(seat) && isString(seat.name) && isCount(seat.color) && (seat.species === undefined || isOneOf(SPECIES_IDS)(seat.species))
  const humans = isObject(options) && Array.isArray(options.players) ? options.players.length : 1
  const validOptions =
    isObject(options) &&
    isString(options.seed) &&
    isOneOf(GALAXY_SIZES)(options.galaxySize) &&
    Number.isInteger(options.rivals) &&
    (options.players === undefined || (isArrayOf(options.players, validSeat) && (options.players as unknown[]).length > 0)) &&
    (options.aiDifficulties === undefined || isArrayOf(options.aiDifficulties, isOneOf(DIFFICULTIES))) &&
    // With several humans the galaxy may hold no AI; humans and AI together fit the galaxy as rivals alone do.
    (options.rivals as number) >= (humans > 1 ? 0 : MIN_RIVALS) &&
    (options.rivals as number) + humans - 1 <= SAVED_MAX_RIVALS_BY_SIZE[options.galaxySize as keyof typeof SAVED_MAX_RIVALS_BY_SIZE] &&
    isOneOf(DIFFICULTIES)(options.difficulty) &&
    isString(options.empireName) &&
    isCount(options.empireColor) &&
    (options.randomEvents === undefined || typeof options.randomEvents === 'boolean') &&
    (options.unrest === undefined || typeof options.unrest === 'boolean') &&
    (options.diplomacy === undefined || typeof options.diplomacy === 'boolean') &&
    (options.megaprojects === undefined || typeof options.megaprojects === 'boolean') &&
    (options.dominance === undefined || typeof options.dominance === 'boolean') &&
    (options.newWorlds === undefined || typeof options.newWorlds === 'boolean') &&
    (options.largeSurfaces === undefined || typeof options.largeSurfaces === 'boolean') &&
    (options.spaceTerrain === undefined || typeof options.spaceTerrain === 'boolean') &&
    (options.freeFlight === undefined || typeof options.freeFlight === 'boolean') &&
    (options.allResearch === undefined || typeof options.allResearch === 'boolean') &&
    (options.richStart === undefined || typeof options.richStart === 'boolean') &&
    (options.species === undefined || isOneOf(SPECIES_IDS)(options.species))

  const validSystem = (sys: Obj) =>
    isString(sys.name) &&
    isNumber(sys.x) &&
    isNumber(sys.y) &&
    isOneOf(STAR_TYPES)(sys.star) &&
    isArrayOf(sys.planetIds, (id) => isPlanetId(id) && (planets[id as string] as Obj).systemId === sys.id) &&
    isArrayOf(sys.neighbours, isSystemId) &&
    (sys.terrain === undefined || isOneOf(SPACE_TERRAINS)(sys.terrain))

  /** An order's price, if it isn't the usual one. */
  const validPaid = (v: unknown) => v === undefined || (isObject(v) && isNumber(v.credits) && isNumber(v.alloys))

  const validTile = (t: unknown) =>
    isObject(t) && isOneOf(TERRAINS)(t.terrain) && (t.building === null || isOneOf(BUILDING_TYPES)(t.building)) && isCount(t.builtAt) &&
    // Defense turrets: a mask of four corners, only on a building.
    (t.turrets === undefined || (Number.isInteger(t.turrets) && (t.turrets as number) >= 0 && (t.turrets as number) < 1 << TURRET.corners && t.building !== null))

  const validPlanet = (p: Obj) => {
    if (!isSystemId(p.systemId) || !isCount(p.orbit) || !isOneOf(PLANET_TYPES)(p.type) || !isOneOf(PLANET_SIZES)(p.size)) return false
    // Classic or large surfaces (GameOptions.largeSurfaces).
    const size = p.size as keyof typeof PLANET_SIZE_SIDE
    const sides = [PLANET_SIZE_SIDE[size], LARGE_SURFACE_SIDE[size]]
    // A shattered planet has no surface left, and no colony.
    if (!(p.ruin === null || p.ruin === 'irradiated' || p.ruin === 'shattered')) return false
    // A name its owner gave it (absent in older saves).
    if (p.name !== undefined && !(isString(p.name) && p.name.length > 0 && p.name.length <= PLANET_NAME_MAX)) return false
    const empty = p.type === 'gas' || p.ruin === 'shattered'
    if (!isArrayOf(p.surface, validTile)) return false
    const tiles = (p.surface as unknown[]).length
    if (empty ? tiles !== 0 : !sides.some((side) => tiles === side * side)) return false
    if (p.colony === null) return true
    if (p.ruin !== null) return false
    const c = p.colony
    return (
      isObject(c) &&
      isEmpireId(c.owner) &&
      isNumber(c.population) &&
      isNumber(c.defense) &&
      c.defense >= 0 &&
      c.population >= 0 &&
      isArrayOf(
        c.construction,
        (o) =>
          isObject(o) &&
          isCount(o.tile) &&
          o.tile < tiles &&
          (isOneOf(BUILDING_TYPES)(o.building) || (o.building === 'turret' && isCount(o.corner) && (o.corner as number) < TURRET.corners)) &&
          isCount(o.daysLeft) &&
          o.daysLeft > 0 &&
          validPaid(o.paid),
      ) &&
      isArrayOf(c.shipQueue, (o) => isObject(o) && isOneOf(SHIP_TYPES)(o.ship) && isCount(o.daysLeft) && o.daysLeft > 0 && validPaid(o.paid)) &&
      (c.repeatShip === null || isOneOf(SHIP_TYPES)(c.repeatShip)) &&
      (c.rallyPoint === null || isPlanetId(c.rallyPoint)) &&
      isCount(c.unrest) &&
      (c.agitatedUntil === null || isCount(c.agitatedUntil)) &&
      (c.buildMode === undefined || isOneOf(BUILD_MODES)(c.buildMode)) &&
      (c.taxRate === undefined || isOneOf(TAX_LEVELS)(c.taxRate)) &&
      (c.development === undefined || (Number.isInteger(c.development) && (c.development as number) >= 0 && (c.development as number) <= DEVELOPMENT.maxLevel))
    )
  }

  const validEmpire = (e: Obj) =>
    isString(e.name) &&
    (e.title === null || isOneOf(EMPIRE_TITLES)(e.title)) &&
    isCount(e.color) &&
    typeof e.isPlayer === 'boolean' &&
    typeof e.pirate === 'boolean' &&
    isOneOf(TEMPERAMENTS)(e.temperament) &&
    (e.dormant === undefined || typeof e.dormant === 'boolean') &&
    (e.sentinel === undefined || e.sentinel === true) &&
    (e.species === undefined || isOneOf(SPECIES_IDS)(e.species)) &&
    (e.difficulty === undefined || isOneOf(DIFFICULTIES)(e.difficulty)) &&
    isSystemId(e.homeSystemId) &&
    isNumber(e.credits) &&
    isNumber(e.alloys) &&
    isArrayOf(e.techs, isOneOf(TECH_IDS)) &&
    (e.techLevels === undefined || (isObject(e.techLevels) && Object.entries(e.techLevels).every(([tech, level]) => isOneOf(TECH_IDS)(tech) && isCount(level)))) &&
    (e.researching === null || (isOneOf(TECH_IDS)(e.researching) && !(e.techs as unknown[]).includes(e.researching))) &&
    isObject(e.researchProgress) &&
    Object.entries(e.researchProgress).every(([tech, points]) => isOneOf(TECH_IDS)(tech) && isNumber(points) && points >= 0) &&
    isArrayOf(e.researchQueue, isOneOf(TECH_IDS)) &&
    new Set(e.researchQueue).size === e.researchQueue.length &&
    e.researchQueue.every((tech) => tech !== e.researching && !(e.techs as unknown[]).includes(tech)) &&
    typeof e.bankrupt === 'boolean' &&
    isCount(e.shipsBuilt) &&
    isCount(e.shipsLost) &&
    isObject(e.superweaponsBuilt) &&
    Object.entries(e.superweaponsBuilt).every(([ship, n]) => isOneOf(SHIP_TYPES)(ship) && isCount(n)) &&
    isCount(e.atomicBombs) &&
    (e.lastEventAt === undefined || isCount(e.lastEventAt)) &&
    (e.surrenderOfferedAt === undefined || isCount(e.surrenderOfferedAt)) &&
    (e.eliminatedAt === null || isCount(e.eliminatedAt)) &&
    isObject(e.knowledge) &&
    Object.entries(e.knowledge).every(([id, k]) => isSystemId(id) && (k === 'explored' || k === 'visible')) &&
    isObject(e.networks) &&
    Object.entries(e.networks).every(
      ([id, n]) =>
        isEmpireId(id) &&
        id !== e.id &&
        isObject(n) &&
        isOneOf(SPY_FUNDINGS)(n.funding) &&
        isNumber(n.strength) &&
        n.strength >= 0 &&
        n.strength <= 100 &&
        isCount(n.reached) &&
        n.reached <= INTEL_LEVELS.length &&
        (n.warnedAt === null || isCount(n.warnedAt)),
    ) &&
    isOneOf(SPY_FUNDINGS)(e.counterIntel) &&
    (e.alertUntil === null || isCount(e.alertUntil)) &&
    isArrayOf(e.machines, isOneOf(MEGAPROJECT_IDS)) &&
    typeof e.megaprojectFocus === 'boolean'

  const validFleet = (f: Obj) =>
    isEmpireId(f.owner) &&
    isArrayOf(f.ships, (sh) => isObject(sh) && isString(sh.id) && isOneOf(SHIP_TYPES)(sh.type) && isNumber(sh.hull)) &&
    (f.ships as unknown[]).length > 0 &&
    isSystemId(f.systemId) &&
    isArrayOf(f.path, isSystemId) &&
    isNumber(f.progress) &&
    f.progress >= 0 &&
    f.progress < 1 &&
    // Optional (absent in saves from before patrols, so those still load).
    (f.patrol === undefined ||
      f.patrol === null ||
      (isObject(f.patrol) &&
        isArrayOf(f.patrol.systems, isSystemId) &&
        f.patrol.systems.length === 2 &&
        (f.patrol.heading === 0 || f.patrol.heading === 1))) &&
    // Optional too.
    (f.guard === undefined || f.guard === null || (isObject(f.guard) && isSystemId(f.guard.post) && typeof f.guard.retake === 'boolean' && (f.guard.attack === undefined || typeof f.guard.attack === 'boolean'))) &&
    (f.bombarding === undefined || f.bombarding === null || isPlanetId(f.bombarding)) &&
    (f.arrivedAt === undefined || isCount(f.arrivedAt))

  const isShipCounts = (v: unknown) => isObject(v) && Object.entries(v).every(([type, n]) => SHIP_TYPES.includes(type as never) && isCount(n))
  const validBattle = (b: Obj) =>
    isSystemId(b.systemId) &&
    isCount(b.startTick) &&
    isCount(b.rounds) &&
    isArrayOf(b.shipIds, isString) &&
    isArrayOf(
      b.sides,
      (side) =>
        isObject(side) &&
        isEmpireId(side.empireId) &&
        isShipCounts(side.ships) &&
        isShipCounts(side.lost) &&
        isArrayOf(side.planetIds, isPlanetId) &&
        isNumber(side.defenseLost),
    )

  const validAiMemory = (m: unknown) =>
    isObject(m) &&
    isObject(m.colonies) &&
    Object.entries(m.colonies).every(
      ([id, c]) =>
        isPlanetId(id) && isObject(c) && isSystemId(c.systemId) && isEmpireId(c.owner) && isNumber(c.population) && isNumber(c.defense) && (c.defenders === undefined || isNumber(c.defenders)) && (c.bases === undefined || isNumber(c.bases)) && isCount(c.tick),
    ) &&
    isObject(m.threats) &&
    Object.entries(m.threats).every(([id, t]) => isSystemId(id) && isObject(t) && isEmpireId(t.owner) && isNumber(t.strength) && isCount(t.tick)) &&
    (m.target === null || isPlanetId(m.target))

  const validLogEntry = (e: unknown) =>
    isObject(e) &&
    isCount(e.id) &&
    isCount(e.tick) &&
    isEmpireId(e.empireId) &&
    isObject(e.message) &&
    isString(e.message.key) &&
    (e.message.params === undefined || isObject(e.message.params)) &&
    (e.systemId === undefined || isSystemId(e.systemId))

  return (
    validOptions &&
    isCount(s.rng) &&
    isCount(s.tick) &&
    isCount(s.nextId) &&
    Object.values(systems).every(validSystem) &&
    Object.values(planets).every(validPlanet) &&
    isArrayOf(s.lanes, (l) => Array.isArray(l) && l.length === 2 && isSystemId(l[0]) && isSystemId(l[1])) &&
    Object.values(empires).every(validEmpire) &&
    Object.values(fleets).every(validFleet) &&
    isArrayOf(s.empireOrder, isEmpireId) &&
    // Every empire is in the turn order once, except the pirates and sentinels (never in it).
    new Set(s.empireOrder).size === (s.empireOrder as unknown[]).length &&
    Object.values(empires).every((e) => (s.empireOrder as unknown[]).includes(e.id) !== (e.pirate === true || e.sentinel === true)) &&
    isEmpireId(s.playerId) &&
    isArrayOf(s.log, validLogEntry) &&
    (s.outcome === null || (isObject(s.outcome) && (s.outcome.result === 'victory' || s.outcome.result === 'defeat') && isCount(s.outcome.tick) && (s.outcome.winner === undefined || s.outcome.winner === null || isEmpireId(s.outcome.winner)))) &&
    isArrayOf(s.pendingBattles, isSystemId) &&
    isArrayOf(
      s.pendingInvasions,
      (p) =>
        isObject(p) &&
        isString(p.fleetId) &&
        p.fleetId in fleets &&
        isPlanetId(p.planetId) &&
        (planets[p.planetId as string] as Obj).colony !== null,
    ) &&
    isArrayOf(
      s.laneBattles,
      (b) =>
        isObject(b) &&
        validBattle(b) &&
        isObject(b.lane) &&
        isArrayOf(b.lane.systems, isSystemId) &&
        (b.lane.systems as unknown[]).length === 2 &&
        isNumber(b.lane.at) &&
        isArrayOf(b.lane.fleetIds, isString),
    ) &&
    isArrayOf(
      s.offers,
      (o) =>
        isObject(o) &&
        isCount(o.id) &&
        isEmpireId(o.empireId) &&
        isPlanetId(o.planetId) &&
        isOneOf(OFFER_KINDS)(o.kind) &&
        (o.kind === 'ship' ? isOneOf(SHIP_TYPES)(o.ship) : o.ship === null) &&
        isCount(o.credits) &&
        isCount(o.alloys) &&
        isCount(o.expiresAt),
    ) &&
    isObject(s.relations) &&
    Object.entries(s.relations).every(([key, r]) => {
      const [a, b] = key.split('|')
      return (
        isEmpireId(a) &&
        isEmpireId(b) &&
        a < b &&
        isObject(r) &&
        (r.status === 'war' || r.status === 'peace') &&
        isCount(r.since) &&
        (r.truceUntil === null || isCount(r.truceUntil)) &&
        (r.lastBattle === null || isCount(r.lastBattle)) &&
        isObject(r.captured) &&
        Object.entries(r.captured).every(([id, n]) => (id === a || id === b) && isCount(n)) &&
        typeof r.treaty === 'boolean' &&
        (r.declaredBy === null || r.declaredBy === a || r.declaredBy === b) &&
        (r.warEndedAt === null || isCount(r.warEndedAt)) &&
        isArrayOf(r.broken, (x) => isObject(x) && (x.by === a || x.by === b) && isCount(x.tick)) &&
        (r.lastProposal === null || isCount(r.lastProposal)) &&
        typeof r.trade === 'boolean' &&
        (r.tradeCancelled === null || (isObject(r.tradeCancelled) && (r.tradeCancelled.by === a || r.tradeCancelled.by === b) && isCount(r.tradeCancelled.tick))) &&
        isArrayOf(r.gifts, (g) => isObject(g) && (g.from === a || g.from === b) && isCount(g.credits) && isCount(g.tick)) &&
        isArrayOf(r.incidents, (x) => isObject(x) && (x.by === a || x.by === b) && isCount(x.tick)) &&
        (r.hostile === undefined || isArrayOf(r.hostile, (x) => x === a || x === b)) &&
        (r.alliance === undefined || typeof r.alliance === 'boolean') &&
        (r.allianceEnded === undefined || r.allianceEnded === null || (isObject(r.allianceEnded) && (r.allianceEnded.by === a || r.allianceEnded.by === b) && isCount(r.allianceEnded.tick))) &&
        (r.endgameSince === undefined || r.endgameSince === null || isCount(r.endgameSince)) &&
        (r.endgameNoticeAt === undefined || r.endgameNoticeAt === null || isCount(r.endgameNoticeAt))
      )
    }) &&
    isArrayOf(
      s.proposals,
      (p) =>
        isObject(p) &&
        isCount(p.id) &&
        isEmpireId(p.from) &&
        isEmpireId(p.to) &&
        isOneOf(PROPOSAL_KINDS)(p.kind) &&
        isCount(p.expiresAt) &&
        (p.kind === 'joinWar' ? isEmpireId(p.against) : p.against === undefined),
    ) &&
    isArrayOf(
      s.megaprojects,
      (m) =>
        isObject(m) &&
        isOneOf(MEGAPROJECT_IDS)(m.project) &&
        isPlanetId(m.planetId) &&
        (planets[m.planetId as string] as Obj).colony !== null &&
        isNumber(m.progress) &&
        m.progress >= 0 &&
        isCount(m.startedAt) &&
        (m.finishedAt === null || isCount(m.finishedAt)) &&
        isObject(m.paid) &&
        isNumber(m.paid.credits) &&
        isNumber(m.paid.alloys),
    ) &&
    isArrayOf(s.lostMegaprojects, isOneOf(MEGAPROJECT_IDS)) &&
    (s.campaign === undefined ||
      (isObject(s.campaign) &&
        typeof s.campaign.mission === 'string' &&
        s.campaign.mission in MISSIONS &&
        isCount(s.campaign.goal) &&
        (s.campaign.story === null || typeof s.campaign.story === 'string') &&
        isArrayOf(s.campaign.locks, isOneOf(CAMPAIGN_LOCKS)) &&
        (s.campaign.refs === undefined || (isObject(s.campaign.refs) && Object.values(s.campaign.refs).every((v) => typeof v === 'string'))))) &&
    (s.dominance === undefined || s.dominance === null || (isObject(s.dominance) && isEmpireId(s.dominance.empireId) && isCount(s.dominance.since))) &&
    (s.lostColonies === undefined ||
      (isObject(s.lostColonies) &&
        Object.entries(s.lostColonies).every(
          ([id, losers]) => isPlanetId(id) && isObject(losers) && Object.entries(losers).every(([loser, taker]) => isEmpireId(loser) && isEmpireId(taker)),
        ))) &&
    isObject(s.rememberedOrders) &&
    Object.entries(s.rememberedOrders).every(
      ([id, byEmpire]) =>
        isPlanetId(id) &&
        isObject(byEmpire) &&
        Object.entries(byEmpire).every(
          ([owner, o]) =>
            isEmpireId(owner) &&
            isObject(o) &&
            isArrayOf(o.shipQueue, isOneOf(SHIP_TYPES)) &&
            (o.repeatShip === null || isOneOf(SHIP_TYPES)(o.repeatShip)) &&
            (o.rallyPoint === null || isPlanetId(o.rallyPoint)),
        ),
    ) &&
    isObject(s.pirates) &&
    Object.entries(s.pirates).every(
      ([id, o]) =>
        id in fleets &&
        isObject(o) &&
        isEmpireId(o.victim) &&
        (o.target === null || isPlanetId(o.target)) &&
        isCount(o.leavesAt) &&
        typeof o.plundered === 'boolean',
    ) &&
    isObject(s.ai) &&
    Object.entries(s.ai).every(([id, m]) => isEmpireId(id) && validAiMemory(m)) &&
    isObject(s.battles) &&
    Object.entries(s.battles).every(([id, b]) => isObject(b) && b.systemId === id && validBattle(b)) &&
    isArrayOf(s.battleReports, (r) => isObject(r) && validBattle(r) && isCount(r.id) && isCount(r.endTick) && isArrayOf(r.outcomes, isOneOf(OUTCOMES)) && (r.outcomes as unknown[]).length === (r.sides as unknown[]).length)
  )
}
