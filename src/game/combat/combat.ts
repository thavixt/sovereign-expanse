// Battles, sieges, repairs and invasion. Battles are fought once per game day (see step.ts)
// in every system where one empire can hurt another it is at war with (relations.ts; with
// diplomacy off, every empire is at war with every other). Fleets only fight while docked; fleets passing through are not intercepted.
import { clearTile, hasTurret } from '../economy/turrets'
import { TURRET } from '../data/buildings'
import { PIRATE_BOUNTY } from '../data/pirates'
import {
  BASE_DEFENSE,
  BATTLE_REPORT_LIMIT,
  CAPTURED_POPULATION_SHARE,
  DAMAGE_SPREAD,
  BATTERY_REACH,
  BATTERY_TROOPS,
  GRAV,
  DEFENDERS_PER_POP,
  DEFENSE_REGEN,
  MIN_POPULATION_AFTER_INVASION,
  PLANET_ATTACK_PER_DEFENSE,
  POPULATION_LOSS_PER_TROOP,
  REPAIR_RATE,
} from '../data/combat'
import { SHIPS, type DamageVs, type ShipSize } from '../data/ships'
import { SPACE_TERRAIN } from '../data/galaxy'
import { TICKS_PER_DAY } from '../data/time'
import { defenseMultiplier, maxHull, modifiersOf, shipAttack } from '../economy/modifiers'
import { colonyReport } from '../economy/economy'
import { developmentOf } from '../economy/development'
import { DEVELOPMENT } from '../data/economy'
import { atWar, noteBattle } from '../diplomacy/relations'
import { earn } from '../economy/money'
import { captureColony, dailyBombardment } from './bombard'
import { Rng } from '../rng'
import { enemyFleetAt, fleetsAt, isDocked, logEvent, withFleet, withoutFleet, withPlanet } from '../state'
import type {
  Battle,
  BattleOutcome,
  BattleReport,
  GameMessage,
  LaneBattle,
  BattleSide,
  Empire,
  EmpireId,
  Fleet,
  FleetId,
  GameState,
  Planet,
  PlanetId,
  ShipCounts,
  ShipId,
  ShipType,
  SystemId,
  SpaceTerrain
} from '../types'

/** Highest planetary defense of a colony: the base, its staffed Defense Batteries and its development, times Planetary Shields. */
export const maxDefense = (state: GameState, planet: Planet): number =>
  (BASE_DEFENSE + colonyReport(state, planet).defense + developmentOf(planet) * DEVELOPMENT.defensePerLevel) * defenseMultiplier(state.empires[planet.colony!.owner])

/** Daily damage a colony deals to enemy ships in its system. */
export const colonyAttack = (planet: Planet): number => (planet.colony ? planet.colony.defense * PLANET_ATTACK_PER_DEFENSE : 0)

/** Total daily attack of some fleets (all of one empire), with its techs. */
const fleetsAttack = (state: GameState, fleets: Fleet[]) =>
  fleets.reduce((sum, f) => sum + f.ships.reduce((a, s) => a + shipAttack(s.type, state.empires[f.owner]), 0), 0)

interface Presence {
  fleets: Fleet[]
  colonies: Planet[]
}

/** Who takes part in a battle in a system: docked fleets and colonies, per empire at war with another there (in turn order). */
const presenceIn = (state: GameState, systemId: SystemId): Map<EmpireId, Presence> => involved(state, everyoneIn(state, systemId))

/** Everyone in a system, at war or not: docked fleets and colonies, per empire. */
function everyoneIn(state: GameState, systemId: SystemId): Map<EmpireId, Presence> {
  const found = new Map<EmpireId, Presence>()
  const get = (id: EmpireId) => {
    if (!found.has(id)) found.set(id, { fleets: [], colonies: [] })
    return found.get(id)!
  }
  for (const fleet of fleetsAt(state, systemId)) get(fleet.owner).fleets.push(fleet)
  for (const pid of state.systems[systemId].planetIds) {
    const planet = state.planets[pid]
    if (planet.colony) get(planet.colony.owner).colonies.push(planet)
  }
  return found
}

/**
 * Only empires at war with another one present take part (a bystander at peace with
 * everyone there is left out), in turn order.
 */
function involved(state: GameState, found: Map<EmpireId, Presence>): Map<EmpireId, Presence> {
  const ids = [...found.keys()]
  return new Map(
    [...found]
      .filter(([id]) => ids.some((other) => atWar(state, id, other)))
      .sort(([a], [b]) => turnRank(state, a) - turnRank(state, b)),
  )
}

/** An empire's place in the turn order; the pirates (not in it) come last. */
const turnRank = (state: GameState, id: EmpireId): number => {
  const i = state.empireOrder.indexOf(id)
  return i < 0 ? state.empireOrder.length : i
}

type Target =
  | { kind: 'ship'; fleetId: FleetId; shipIndex: number; size: ShipSize; weight: number }
  | { kind: 'colony'; planetId: PlanetId; weight: number }

/** Part of a volley: the attack of one ship type (or of colonies), with its multipliers by target. */
interface Gun {
  attack: number
  damageVs: DamageVs
}

interface Volley {
  empireId: EmpireId
  guns: Gun[]
  targets: Target[]
}

const COLONY_GUN: DamageVs = { light: 1, heavy: 1, planet: 1 }

/** The guns of some fleets (all of one empire), one per ship type, with its techs; `boost` multiplies a fleet's (an ambush). */
function fleetGuns(state: GameState, fleets: Fleet[], boost: (fleet: Fleet) => number = () => 1): Gun[] {
  const attack = new Map<ShipType, number>()
  for (const f of fleets) {
    const k = boost(f)
    for (const s of f.ships) {
      const a = shipAttack(s.type, state.empires[f.owner]) * k
      if (a > 0) attack.set(s.type, (attack.get(s.type) ?? 0) + a)
    }
  }
  return [...attack].map(([type, a]) => ({ attack: a, damageVs: SHIPS[type].damageVs }))
}

/**
 * Everything that fires this round. Ships fire at enemy ships and at enemy colonies that
 * still have defense; colonies fire at enemy ships only (two colonies never fight).
 */
function volleysIn(state: GameState, presence: Map<EmpireId, Presence>, boost?: (fleet: Fleet) => number): Volley[] {
  const volleys: Volley[] = []
  for (const [empireId, own] of presence) {
    const enemyShips: Target[] = []
    const enemyColonies: Target[] = []
    for (const [other, theirs] of presence) {
      if (!atWar(state, empireId, other)) continue
      for (const f of theirs.fleets) {
        f.ships.forEach((s, i) => enemyShips.push({ kind: 'ship', fleetId: f.id, shipIndex: i, size: SHIPS[s.type].size, weight: s.hull }))
      }
      for (const p of theirs.colonies) if (p.colony!.defense > 0) enemyColonies.push({ kind: 'colony', planetId: p.id, weight: p.colony!.defense })
    }
    const guns = fleetGuns(state, own.fleets, boost)
    if (guns.length > 0 && enemyShips.length + enemyColonies.length > 0) {
      volleys.push({ empireId, guns, targets: [...enemyShips, ...enemyColonies] })
    }
    const fromColonies = own.colonies.reduce((sum, p) => sum + colonyAttack(p), 0)
    if (fromColonies > 0 && enemyShips.length > 0) volleys.push({ empireId, guns: [{ attack: fromColonies, damageVs: COLONY_GUN }], targets: enemyShips })
  }
  return volleys
}

const addCount = (counts: ShipCounts, type: keyof ShipCounts, n = 1): ShipCounts => ({ ...counts, [type]: (counts[type] ?? 0) + n })

/** The battle record with every empire and ship now present counted in. */
function joinBattle(battle: Battle, presence: Map<EmpireId, Presence>): Battle {
  const sides = [...battle.sides]
  const shipIds = new Set(battle.shipIds)
  for (const [empireId, own] of presence) {
    let index = sides.findIndex((s) => s.empireId === empireId)
    if (index < 0) {
      sides.push({ empireId, ships: {}, lost: {}, planetIds: [], defenseLost: 0 })
      index = sides.length - 1
    }
    let side: BattleSide = sides[index]
    for (const f of own.fleets) {
      for (const ship of f.ships) {
        if (shipIds.has(ship.id)) continue
        shipIds.add(ship.id)
        side = { ...side, ships: addCount(side.ships, ship.type) }
      }
    }
    const planetIds = [...new Set([...side.planetIds, ...own.colonies.map((p) => p.id)])]
    sides[index] = { ...side, planetIds }
  }
  return { ...battle, sides, shipIds: [...shipIds] }
}

const hasBomber = (fleets: Fleet[]) => fleets.some((f) => f.ships.some((ship) => ship.type === 'suicideBomber'))

/**
 * Can't hurt anybody here: no armed ship, no colony with defense, and no Suicide Bomber (which can still go off). Such an
 * empire's ships are defenseless.
 */
function defenseless(state: GameState, own: Presence): boolean {
  return fleetsAttack(state, own.fleets) === 0 && !own.colonies.some((c) => colonyAttack(c) > 0) && !hasBomber(own.fleets)
}

/**
 * Defenseless ships facing enemy warships are all destroyed in the first round: a fleet of troop transports, colony ships
 * or scouts caught by warships has nothing to fight with. (A colony's guns alone only wear them down, as before.) They
 * count as lost in the battle (its report and the empire's losses). Null when no one here is caught so.
 */
function routDefenseless(state: GameState, battle: Battle, presence: Map<EmpireId, Presence>): { state: GameState; battle: Battle } | null {
  const caught = [...presence].filter(
    ([id, own]) => own.fleets.length > 0 && defenseless(state, own) && [...presence].some(([other, theirs]) => atWar(state, id, other) && fleetsAttack(state, theirs.fleets) > 0),
  )
  if (caught.length === 0) return null
  let s = state
  const sides = battle.sides.map((side) => ({ ...side }))
  for (const [empireId, own] of caught) {
    const side = sides.find((x) => x.empireId === empireId)!
    let lost = 0
    for (const fleet of own.fleets) {
      for (const ship of fleet.ships) side.lost = addCount(side.lost, ship.type)
      lost += fleet.ships.length
      s = withoutFleet(s, fleet.id)
    }
    const empire = s.empires[empireId]
    s = { ...s, empires: { ...s.empires, [empireId]: { ...empire, shipsLost: empire.shipsLost + lost } } }
  }
  return { state: s, battle: { ...battle, sides } }
}

/**
 * A Suicide Bomber in a battle with enemy ships detonates: every enemy ship there is
 * destroyed, and so is the bomber. Only one detonates per round (the first empire's).
 * Returns null if no bomber is set to go off.
 */
function detonateBomber(
  state: GameState,
  battle: Battle,
  presence: Map<EmpireId, Presence>,
  systemId: SystemId,
): { state: GameState; battle: Battle } | null {
  const bomberOwner = [...presence].find(
    ([id, own]) => hasBomber(own.fleets) && [...presence].some(([other, theirs]) => atWar(state, id, other) && theirs.fleets.length > 0),
  )?.[0]
  if (!bomberOwner) return null
  let s = state
  const sides = battle.sides.map((side) => ({ ...side }))
  const sideOf = (empireId: EmpireId) => sides.find((side) => side.empireId === empireId)!
  const lose = (fleet: Fleet, ships: Fleet['ships']) => {
    const side = sideOf(fleet.owner)
    for (const ship of ships) side.lost = addCount(side.lost, ship.type)
    const empire = s.empires[fleet.owner]
    s = { ...s, empires: { ...s.empires, [fleet.owner]: { ...empire, shipsLost: empire.shipsLost + ships.length } } }
  }
  for (const [empireId, own] of presence) {
    for (const fleet of own.fleets) {
      if (atWar(state, empireId, bomberOwner)) {
        lose(fleet, fleet.ships)
        s = withoutFleet(s, fleet.id)
      }
    }
  }
  const carrier = presence.get(bomberOwner)!.fleets.find((f) => hasBomber([f]))!
  const index = carrier.ships.findIndex((ship) => ship.type === 'suicideBomber')
  lose(carrier, [carrier.ships[index]])
  const rest = carrier.ships.filter((_, i) => i !== index)
  s = rest.length > 0 ? withFleet(s, { ...carrier, ships: rest }) : withoutFleet(s, carrier.id)
  for (const empireId of presence.keys()) s = logEvent(s, empireId, { key: 'log.bomberDetonated', params: { system: systemId, empire: bomberOwner } }, systemId)
  return { state: s, battle: { ...battle, sides } }
}

/** Empires still able to fight in the system: armed ships, or a colony with defense left. */
function armedEmpires(state: GameState, presence: Map<EmpireId, Presence>): Set<EmpireId> {
  const armed = new Set<EmpireId>()
  for (const [id, own] of presence) {
    if (fleetsAttack(state, own.fleets) > 0 || own.colonies.some((p) => p.colony!.defense > 0)) armed.add(id)
  }
  return armed
}

/**
 * Records a finished battle: a report, and a log entry for every side. `presence` is everyone
 * left where it was fought (the one side still armed is the victor). The caller removes the
 * battle from wherever it was kept.
 */
function endBattle(state: GameState, battle: Battle, presence: Map<EmpireId, Presence>): GameState {
  const armed = armedEmpires(state, presence)
  const survivors = battle.sides.filter((s) => armed.has(s.empireId))
  const outcomes: BattleOutcome[] = battle.sides.map((side) => {
    if (survivors.length === 1) return armed.has(side.empireId) ? 'victory' : 'defeat'
    if (survivors.length === 0) return 'draw'
    return armed.has(side.empireId) ? 'draw' : 'defeat'
  })
  const { systemId, startTick, rounds, sides, shipIds } = battle
  const report: BattleReport = { systemId, startTick, rounds, sides, shipIds, id: state.nextId, endTick: state.tick, outcomes }
  const reports = [...state.battleReports, report]
  let s: GameState = {
    ...state,
    nextId: state.nextId + 1,
    battleReports: reports.length > BATTLE_REPORT_LIMIT ? reports.slice(-BATTLE_REPORT_LIMIT) : reports,
  }
  const key: Record<BattleOutcome, string> = { victory: 'log.battleWon', defeat: 'log.battleLost', draw: 'log.battleDraw' }
  battle.sides.forEach((side, i) => {
    s = logEvent(s, side.empireId, { key: key[outcomes[i]], params: { system: battle.systemId, report: report.id } }, battle.systemId)
  })
  return payBounty(s, battle)
}

/** Every pirate ship lost in the battle pays PIRATE_BOUNTY to each empire that fought them. */
function payBounty(state: GameState, battle: Battle): GameState {
  const pirates = battle.sides.filter((side) => state.empires[side.empireId]?.pirate)
  const sunk = pirates.reduce((n, side) => n + Object.values(side.lost).reduce((a, b) => a + (b ?? 0), 0), 0)
  if (sunk === 0) return state
  let s = state
  for (const side of battle.sides) {
    const empire = s.empires[side.empireId]
    if (empire.pirate) continue
    const amount = sunk * PIRATE_BOUNTY
    s = earn(s, empire.id, amount)
    s = logEvent(s, empire.id, { key: 'log.pirateBounty', params: { amount, system: battle.systemId } }, battle.systemId)
  }
  return s
}

/** Where a battle round is fought: who is there now, and who is there after the round. */
interface Arena {
  presence: Map<EmpireId, Presence>
  refresh: (state: GameState) => Map<EmpireId, Presence>
  /** Logged to every empire that joins the battle. */
  startMessage: GameMessage
  /** Log entries point here (and the report is filed under it). */
  systemId: SystemId
  /** A battle in a system with a nebula or an asteroid field (not on a lane): its ambush or cover. */
  terrain?: SpaceTerrain
}

/** Stopped where it is for a day or more (or since before arrivals were noted): hidden there from newcomers. */
const waiting = (state: GameState, fleet: Fleet) => fleet.arrivedAt === undefined || state.tick - fleet.arrivedAt >= TICKS_PER_DAY

/**
 * One day of battle: every volley at once, then losses are applied. Returns the battle as
 * it stands (null if nobody could fight and there was no battle), and whether it is over.
 */
function battleRound(
  state: GameState,
  arena: Arena,
  existing: Battle | undefined,
  rng: Rng,
): { state: GameState; battle: Battle | null; over: boolean } {
  const { systemId } = arena
  let presence = arena.presence
  // A nebula's ambush: on the battle's first day, the fleets already waiting there hit harder.
  const ambush = arena.terrain === 'nebula' && !existing ? (fleet: Fleet) => (waiting(state, fleet) ? SPACE_TERRAIN.nebulaAmbush : 1) : undefined
  // An asteroid field's cover: ships take less.
  const cover = arena.terrain === 'asteroids' ? SPACE_TERRAIN.asteroidCover : 1
  let volleys = volleysIn(state, presence, ambush)
  if (volleys.length === 0) return { state, battle: existing ?? null, over: true }

  let s = noteBattle(state, [...presence.keys()])
  let battle: Battle = existing ?? { systemId, startTick: state.tick, rounds: 0, sides: [], shipIds: [] }
  for (const empireId of presence.keys()) {
    if (!battle.sides.some((side) => side.empireId === empireId)) s = logEvent(s, empireId, arena.startMessage, systemId)
  }
  battle = joinBattle(battle, presence)

  // Defenseless ships caught by an armed enemy are lost at once: there is nothing to fight out.
  const rout = routDefenseless(s, battle, presence)
  if (rout) {
    s = rout.state
    battle = rout.battle
    presence = arena.refresh(s)
    volleys = volleysIn(s, presence, ambush)
    if (volleys.length === 0) return { state: s, battle: { ...battle, rounds: battle.rounds + 1 }, over: true }
  }

  const blast = detonateBomber(s, battle, presence, systemId)
  if (blast) {
    const after = { ...blast.battle, rounds: blast.battle.rounds + 1 }
    return { state: blast.state, battle: after, over: volleysIn(blast.state, arena.refresh(blast.state)).length === 0 }
  }

  // Each volley is split over its targets in proportion to their hull / defense; each ship
  // type's part of it is then multiplied by its bonus against that kind of target.
  const shipDamage = new Map<string, number>()
  const colonyDamage = new Map<PlanetId, number>()
  for (const volley of volleys) {
    const roll = rng.range(1 - DAMAGE_SPREAD, 1 + DAMAGE_SPREAD)
    const total = volley.targets.reduce((sum, t) => sum + t.weight, 0)
    for (const t of volley.targets) {
      const against = t.kind === 'ship' ? t.size : 'planet'
      const damage = roll * volley.guns.reduce((sum, g) => sum + g.attack * g.damageVs[against], 0)
      const share = (damage * t.weight) / total
      if (t.kind === 'ship') {
        const key = `${t.fleetId}#${t.shipIndex}`
        shipDamage.set(key, (shipDamage.get(key) ?? 0) + share * cover)
      } else {
        colonyDamage.set(t.planetId, (colonyDamage.get(t.planetId) ?? 0) + share)
      }
    }
  }

  const sides = battle.sides.map((side) => ({ ...side }))
  const sideOf = (empireId: EmpireId) => sides.find((side) => side.empireId === empireId)!
  for (const [, own] of presence) {
    for (const fleet of own.fleets) {
      const survivors = []
      for (const [i, ship] of fleet.ships.entries()) {
        const hull = ship.hull - (shipDamage.get(`${fleet.id}#${i}`) ?? 0)
        if (hull > 0) {
          survivors.push(hull === ship.hull ? ship : { ...ship, hull })
        } else {
          const side = sideOf(fleet.owner)
          side.lost = addCount(side.lost, ship.type)
        }
      }
      const lost = fleet.ships.length - survivors.length
      if (lost > 0) {
        const empire = s.empires[fleet.owner]
        s = { ...s, empires: { ...s.empires, [fleet.owner]: { ...empire, shipsLost: empire.shipsLost + lost } } }
      }
      if (survivors.length === 0) s = withoutFleet(s, fleet.id)
      else if (survivors.some((ship, i) => ship !== fleet.ships[i]) || lost > 0) s = withFleet(s, { ...fleet, ships: survivors })
    }
    for (const planet of own.colonies) {
      const damage = colonyDamage.get(planet.id)
      if (!damage) continue
      const colony = planet.colony!
      const defense = Math.max(0, colony.defense - damage)
      sideOf(colony.owner).defenseLost += colony.defense - defense
      s = withPlanet(s, { ...planet, colony: { ...colony, defense } })
      if (defense === 0) {
        s = logEvent(s, colony.owner, { key: 'log.colonyBesieged', params: { planet: planet.id } }, systemId)
        for (const other of presence.keys()) {
          if (atWar(s, other, colony.owner)) s = logEvent(s, other, { key: 'log.siegeBegun', params: { planet: planet.id } }, systemId)
        }
      }
    }
  }

  battle = { ...battle, sides, rounds: battle.rounds + 1 }
  // Over as soon as nobody can hurt anybody any more (e.g. one side was destroyed).
  return { state: s, battle, over: volleysIn(s, arena.refresh(s)).length === 0 }
}

const withoutSystemBattle = (state: GameState, systemId: SystemId): GameState => {
  const battles = { ...state.battles }
  delete battles[systemId]
  return { ...state, battles }
}

/** One day of battle in a system. */
function fightRound(state: GameState, systemId: SystemId, rng: Rng): GameState {
  const arena: Arena = {
    presence: presenceIn(state, systemId),
    refresh: (s) => presenceIn(s, systemId),
    startMessage: { key: 'log.battleStarted', params: { system: systemId } },
    systemId,
    terrain: state.systems[systemId].terrain,
  }
  const { state: s, battle, over } = battleRound(state, arena, state.battles[systemId], rng)
  if (!battle) return s
  if (over) return endBattle(withoutSystemBattle(s, systemId), battle, everyoneIn(s, systemId))
  return { ...s, battles: { ...s.battles, [systemId]: battle } }
}

// ---------------------------------------------------------------- battles on hyperlanes

/** Fleets closer than this (share of a lane) count as meeting. */
const MEET_DISTANCE = 0.02

/** A moving fleet's lane (its two systems in id order) and where along it it is (0 at the first). */
function lanePosition(fleet: Fleet): { systems: [SystemId, SystemId]; key: string; at: number } | null {
  if (fleet.path.length === 0) return null
  const a = fleet.systemId
  const b = fleet.path[0]
  const [lo, hi] = a < b ? [a, b] : [b, a]
  return { systems: [lo, hi], key: `${lo}|${hi}`, at: a === lo ? fleet.progress : 1 - fleet.progress }
}

/** The fleet placed at `at` along its lane (0 at the lane's first system). */
const placedAt = (fleet: Fleet, lo: SystemId, at: number): Fleet => ({ ...fleet, progress: fleet.systemId === lo ? at : 1 - at })

/** Who takes part in a lane battle: its fleets that still exist, per empire at war with another there. */
const lanePresence = (state: GameState, battle: LaneBattle): Map<EmpireId, Presence> => involved(state, everyoneInLaneBattle(state, battle))

/** A lane battle's fleets that still exist, per empire, at war or not. */
function everyoneInLaneBattle(state: GameState, battle: LaneBattle): Map<EmpireId, Presence> {
  const found = new Map<EmpireId, Presence>()
  for (const id of battle.lane.fleetIds) {
    const fleet = state.fleets[id]
    if (!fleet) continue
    if (!found.has(fleet.owner)) found.set(fleet.owner, { fleets: [], colonies: [] })
    found.get(fleet.owner)!.fleets.push(fleet)
  }
  return found
}

/** Fleets that are fighting on a lane (they don't move until the battle is over). */
export const engagedFleets = (state: GameState): Set<FleetId> => new Set(state.laneBattles.flatMap((b) => b.lane.fleetIds))

/**
 * After movement (`before` → `after`): hostile fleets that met on a hyperlane — passed each
 * other, or came within MEET_DISTANCE — stop there and start a battle, or join the one
 * already going on at that point. Only if one of them is armed; unarmed fleets pass by.
 */
export function engageOnLanes(before: GameState, after: GameState): GameState {
  let s = after
  const engaged = engagedFleets(s)
  const moving = Object.values(s.fleets)
    .filter((fleet) => fleet.path.length > 0)
    .map((fleet) => ({ id: fleet.id, was: before.fleets[fleet.id] ? lanePosition(before.fleets[fleet.id]) : null }))
    .sort((a, b) => a.id.localeCompare(b.id))

  for (let i = 0; i < moving.length; i++) {
    for (let j = i + 1; j < moving.length; j++) {
      const a = s.fleets[moving[i].id]
      const b = s.fleets[moving[j].id]
      if (!a || !b || !atWar(s, a.owner, b.owner)) continue
      const pa = lanePosition(a)!
      const pb = lanePosition(b)!
      if (pa.key !== pb.key) continue
      if (fleetsAttack(s, [a]) === 0 && fleetsAttack(s, [b]) === 0) continue
      const battleOf = (id: FleetId) => s.laneBattles.findIndex((lb) => lb.lane.fleetIds.includes(id))
      const ia = battleOf(a.id)
      const ib = battleOf(b.id)
      if (ia >= 0 && ia === ib) continue
      // Met: passed each other this tick (their order along the lane flipped), or are close.
      const wasA = engaged.has(a.id) ? pa : moving[i].was
      const wasB = engaged.has(b.id) ? pb : moving[j].was
      const crossed =
        wasA !== null && wasB !== null && wasA.key === pa.key && wasB.key === pb.key && Math.sign(wasA.at - wasB.at) !== Math.sign(pa.at - pb.at)
      if (!crossed && Math.abs(pa.at - pb.at) > MEET_DISTANCE) continue

      if (ia >= 0 || ib >= 0) {
        // Join the battle already going on there.
        const index = ia >= 0 ? ia : ib
        const joining = ia >= 0 ? b : a
        const battle = s.laneBattles[index]
        const laneBattles = [...s.laneBattles]
        laneBattles[index] = { ...battle, lane: { ...battle.lane, fleetIds: [...battle.lane.fleetIds, joining.id] } }
        s = withFleet({ ...s, laneBattles }, placedAt(joining, battle.lane.systems[0], battle.lane.at))
      } else {
        const at = (pa.at + pb.at) / 2
        const [lo, hi] = pa.systems
        const battle: LaneBattle = {
          systemId: at <= 0.5 ? lo : hi,
          startTick: s.tick,
          rounds: 0,
          sides: [],
          shipIds: [],
          lane: { systems: [lo, hi], at, fleetIds: [a.id, b.id] },
        }
        s = withFleet(withFleet({ ...s, laneBattles: [...s.laneBattles, battle] }, placedAt(a, lo, at)), placedAt(b, lo, at))
      }
      engaged.add(a.id)
      engaged.add(b.id)
    }
  }
  return s
}

/** One day of every battle on the hyperlanes; finished ones release their fleets. */
function fightLaneBattles(state: GameState, rng: Rng): GameState {
  let s = state
  for (const original of state.laneBattles) {
    const index = s.laneBattles.indexOf(original)
    const [lo, hi] = original.lane.systems
    const arena: Arena = {
      presence: lanePresence(s, original),
      refresh: (next) => lanePresence(next, original),
      startMessage: { key: 'log.laneBattleStarted', params: { system: lo, other: hi } },
      systemId: original.systemId,
    }
    const { state: next, battle, over } = battleRound(s, arena, original.rounds > 0 ? original : undefined, rng)
    const laneBattles = [...next.laneBattles]
    if (over || !battle) {
      laneBattles.splice(index, 1)
      s = { ...next, laneBattles }
      if (battle) s = endBattle(s, battle, everyoneInLaneBattle(next, original))
    } else {
      laneBattles[index] = { ...battle, lane: original.lane }
      s = { ...next, laneBattles }
    }
  }
  return s
}

/** Defense regeneration (no enemy fleet in the system) and the cap after losing batteries. */
function regenerateDefenses(state: GameState): GameState {
  let s = state
  for (const planet of Object.values(state.planets)) {
    const colony = planet.colony
    if (!colony) continue
    const max = maxDefense(s, planet)
    const regen = enemyFleetAt(s, planet.systemId, colony.owner) ? 0 : DEFENSE_REGEN
    const defense = Math.min(max, colony.defense + regen)
    if (defense !== colony.defense) s = withPlanet(s, { ...planet, colony: { ...colony, defense } })
  }
  return s
}

/**
 * Ships docked in a system with one of their empire's Shipyards repair a share of their hull.
 * With Field Repairs, ships stopped anywhere else repair a smaller share, outside battle.
 */
function repairShips(state: GameState): GameState {
  let s = state
  for (const fleet of Object.values(state.fleets)) {
    if (!isDocked(fleet)) continue
    const hasShipyard = s.systems[fleet.systemId].planetIds.some((pid) => {
      const p = s.planets[pid]
      return p.colony?.owner === fleet.owner && p.surface.some((t) => t.building === 'shipyard')
    })
    const mods = modifiersOf(s.empires[fleet.owner])
    const repair = (hasShipyard ? REPAIR_RATE : s.battles[fleet.systemId] ? 0 : mods.fieldRepairRate) * mods.repairMultiplier
    // Bio-Ships heal themselves anywhere, in battle too: whichever is faster.
    const rate = Math.max(repair, mods.bioRepairRate)
    if (rate === 0) continue
    let changed = false
    const ships = fleet.ships.map((ship) => {
      const max = maxHull(ship.type, s.empires[fleet.owner])
      if (ship.hull >= max) return ship
      changed = true
      return { ...ship, hull: Math.min(max, ship.hull + max * rate) }
    })
    if (changed) s = withFleet(s, { ...fleet, ships })
  }
  return s
}

/** The daily combat phase: battles everywhere, then defense regeneration and repairs. */
export function dailyCombat(state: GameState, tacticalEmpire: EmpireId | null = null, tacticalMinShips = 0): GameState {
  const rng = new Rng(state.rng)
  let s = state
  const systems = new Set<SystemId>(Object.keys(state.battles) as SystemId[])
  for (const fleet of Object.values(state.fleets)) if (isDocked(fleet)) systems.add(fleet.systemId)
  // Fixed order (by system id) so the RNG draws are always the same.
  const pending: SystemId[] = []
  for (const systemId of [...systems].sort()) {
    // The player fights ship battles in 2D (an option): leave this one for them, if it is big enough (another option).
    if (tacticalEmpire && isShipBattle(s, systemId, tacticalEmpire) && battleShips(s, systemId) >= tacticalMinShips) {
      pending.push(systemId)
      continue
    }
    s = fightRound(s, systemId, rng)
  }
  s = fightLaneBattles(s, rng)
  for (const systemId of pending) {
    for (const empireId of presenceIn(s, systemId).keys()) {
      s = logEvent(s, empireId, { key: 'log.battleStarted', params: { system: systemId } }, systemId)
    }
  }
  s = dailyBombardment(s)
  s = regenerateDefenses(s)
  s = repairShips(s)
  return { ...s, rng: rng.state, ...(pending.length > 0 ? { pendingBattles: [...s.pendingBattles, ...pending] } : {}) }
}

/** The ships in a system's battle: those there of every side taking part (docs/ENDGAME.md: small ones may be simulated). */
export function battleShips(state: GameState, systemId: SystemId): number {
  let ships = 0
  for (const side of presenceIn(state, systemId).values()) for (const fleet of side.fleets) ships += fleet.ships.length
  return ships
}

/**
 * True if the empire's armed ships meet an enemy's armed ships in the system: a ship battle, which the player may fight
 * in 2D instead of simulated. (Defenseless ships on either side are lost at once in the simulated round.)
 */
export function isShipBattle(state: GameState, systemId: SystemId, empireId: EmpireId): boolean {
  const presence = presenceIn(state, systemId)
  const own = presence.get(empireId)
  if (!own || own.fleets.length === 0) return false
  // Suicide Bombers only go off in simulated battles.
  if ([...presence.values()].some((p) => hasBomber(p.fleets))) return false
  // Only a fight between armed ships: defenseless ships on either side are lost at once in the simulated round.
  if (fleetsAttack(state, own.fleets) === 0) return false
  for (const [id, other] of presence) {
    if (atWar(state, id, empireId) && fleetsAttack(state, other.fleets) > 0) return true
  }
  return false
}

/**
 * The result of a battle fought in 2D: the final hull of the ships that fought (0 or less:
 * destroyed). Applies the losses, then records the battle like any other (report, log).
 */
export function resolveShipBattle(state: GameState, systemId: SystemId, hulls: Readonly<Record<ShipId, number>>): GameState {
  const presence = presenceIn(state, systemId)
  let battle = joinBattle(state.battles[systemId] ?? { systemId, startTick: state.tick, rounds: 0, sides: [], shipIds: [] }, presence)
  const sides = battle.sides.map((side) => ({ ...side }))
  let s = state
  for (const [owner, own] of presence) {
    const side = sides.find((x) => x.empireId === owner)!
    for (const fleet of own.fleets) {
      const survivors = []
      for (const ship of fleet.ships) {
        const hull = Math.min(ship.hull, hulls[ship.id] ?? ship.hull)
        if (hull > 0) survivors.push(hull === ship.hull ? ship : { ...ship, hull })
        else side.lost = addCount(side.lost, ship.type)
      }
      const lost = fleet.ships.length - survivors.length
      if (lost > 0) {
        const empire = s.empires[owner]
        s = { ...s, empires: { ...s.empires, [owner]: { ...empire, shipsLost: empire.shipsLost + lost } } }
      }
      if (survivors.length === 0) s = withoutFleet(s, fleet.id)
      else if (lost > 0 || survivors.some((ship, i) => ship !== fleet.ships[i])) s = withFleet(s, { ...fleet, ships: survivors })
    }
  }
  battle = { ...battle, sides, rounds: battle.rounds + 1 }
  s = withoutSystemBattle({ ...s, pendingBattles: s.pendingBattles.filter((id) => id !== systemId) }, systemId)
  return endBattle(s, battle, everyoneIn(s, systemId))
}

/** Troops a fleet would land: every Troop Transport, with as many troops as its empire's species puts in one. */
export const invasionTroops = (fleet: Fleet, empire: Pick<Empire, 'techs' | 'species'>): number => {
  const per = modifiersOf(empire).troopsPerTransport
  return fleet.ships.reduce((sum, s) => sum + (s.type === 'troopTransport' ? per : s.type === 'gravTransport' ? per * GRAV.troopsShare : 0), 0)
}

/** Whether a ship lands troops (a Troop or Grav Transport). */
export const isTransport = (type: ShipType): boolean => type === 'troopTransport' || type === 'gravTransport'

/** The colony's Defense Batteries that fight an invasion: the staffed ones, by tile (in tile order). */
export function groundBatteries(state: GameState, planet: Planet): number[] {
  if (!planet.colony) return []
  const { working } = colonyReport(state, planet)
  return planet.surface.flatMap((t, i) => (t.building === 'defenseBattery' && working[i] ? [i] : []))
}

/** The tiles a Defense Battery on `tile` covers on the ground: those whose centre is within BATTERY_REACH tiles of its own. */
export function batteryCover(side: number, tile: number): number[] {
  const x = tile % side
  const y = Math.floor(tile / side)
  const reach = Math.floor(BATTERY_REACH)
  const cover: number[] = []
  for (let ny = Math.max(0, y - reach); ny <= Math.min(side - 1, y + reach); ny++) {
    for (let nx = Math.max(0, x - reach); nx <= Math.min(side - 1, x + reach); nx++) {
      if (Math.hypot(nx - x, ny - y) <= BATTERY_REACH) cover.push(ny * side + nx)
    }
  }
  return cover
}

/** Troops one of the colony's Defense Batteries counts as (BATTERY_TROOPS, ×1.5 with Resonant Lattice). */
export const batteryTroops = (state: GameState, planet: Planet): number =>
  planet.colony ? BATTERY_TROOPS * modifiersOf(state.empires[planet.colony.owner]).batteryMultiplier : 0

/** The colony's population that defends it, in troops. */
export const militiaTroops = (planet: Planet): number => (planet.colony ? planet.colony.population * DEFENDERS_PER_POP : 0)

/** The colony's defense turrets, each as tile × TURRET.corners + corner (in that order). They need no worker. */
export function groundTurrets(planet: Planet): number[] {
  if (!planet.colony) return []
  return planet.surface.flatMap((t, i) => (t.turrets ? Array.from({ length: TURRET.corners }, (_, c) => c).filter((c) => hasTurret(t, c)).map((c) => i * TURRET.corners + c) : []))
}

/** Troops defending a colony: its population, its staffed Defense Batteries and its defense turrets. */
export const defendingTroops = (state: GameState, planet: Planet): number =>
  militiaTroops(planet) + groundBatteries(state, planet).length * batteryTroops(state, planet) + groundTurrets(planet).length * TURRET.troops

/**
 * Lands every Troop Transport of the fleet on the planet (already validated: besieged
 * enemy colony), fought out at once. More troops than defenders captures the colony with
 * its buildings, at a cost of one troop per defender; otherwise the troops are lost, and
 * the fighting still costs the defenders population.
 */
export function invade(state: GameState, fleetId: FleetId, planetId: PlanetId): GameState {
  const planet = state.planets[planetId]
  // The tank upgrades (Tank Plating, Heavy Cannons) make each troop count for more; survivors are still bodies.
  const attacker = state.empires[state.fleets[fleetId].owner]
  const troops = invasionTroops(state.fleets[fleetId], attacker) * modifiersOf(attacker).groundTroopsMultiplier
  const defenders = defendingTroops(state, planet)
  const won = troops > defenders
  const troopsLeft = won ? troops - defenders : 0
  const defendersLeft = won ? 0 : Math.max(0, defenders - troops * POPULATION_LOSS_PER_TROOP * DEFENDERS_PER_POP)
  // Batteries fall with the share of the defence the troops broke: every one in a won invasion.
  const batteries = groundBatteries(state, planet)
  const broken = defenders > 0 ? 1 - defendersLeft / defenders : 1
  const batteriesLost = batteries.slice(0, Math.floor(batteries.length * broken + 1e-9))
  // Turrets likewise.
  const turrets = groundTurrets(planet)
  const turretsLost = turrets.slice(0, Math.floor(turrets.length * broken + 1e-9))
  return settleInvasion(state, fleetId, planetId, troopsLeft, defendersLeft, batteriesLost, turretsLost)
}

/** Puts an invasion aside to be fought on the ground in 2D (see resolveInvasion). */
export function startGroundBattle(state: GameState, fleetId: FleetId, planetId: PlanetId): GameState {
  const planet = state.planets[planetId]
  const fleet = state.fleets[fleetId]
  let s: GameState = { ...state, pendingInvasions: [...state.pendingInvasions, { fleetId, planetId }] }
  s = logEvent(s, fleet.owner, { key: 'log.troopsLanding', params: { planet: planetId } }, planet.systemId)
  return logEvent(s, planet.colony!.owner, { key: 'log.invadersLanding', params: { planet: planetId } }, planet.systemId)
}

/**
 * The 2D ground battle's result: the troops and defenders left standing (batteries in troops), and the buildings
 * destroyed (batteries, and any the invader set out to raze).
 */
export function resolveInvasion(
  state: GameState,
  planetId: PlanetId,
  troopsLeft: number,
  defendersLeft: number,
  buildingsLost: readonly number[] = [],
  turretsLost: readonly number[] = [],
): GameState {
  const pending = state.pendingInvasions.find((p) => p.planetId === planetId)!
  const s = { ...state, pendingInvasions: state.pendingInvasions.filter((p) => p !== pending) }
  return settleInvasion(s, pending.fleetId, planetId, troopsLeft, defendersLeft, buildingsLost, turretsLost)
}

/**
 * The outcome of a ground battle, however it was fought. The invaders win if no defenders
 * are left and some troops are. Surviving troops board transports again (whole crews only,
 * the healthiest ships first); the rest of the transports are used up. The buildings destroyed (batteries, and in 2D
 * any the invader razed) are gone from the colony, whoever holds it after; both sides are told how many. If the invaders lose or retreat, the colony loses the population that
 * fell defending it (the defenders left, less the batteries still standing).
 */
function settleInvasion(
  state: GameState,
  fleetId: FleetId,
  planetId: PlanetId,
  troopsLeft: number,
  defendersLeft: number,
  buildingsLost: readonly number[],
  turretsLost: readonly number[] = [],
): GameState {
  const fleet = state.fleets[fleetId]
  const before = state.planets[planetId]
  const defenders = defendingTroops(state, before)
  const lost = new Set(buildingsLost.filter((i) => before.surface[i]?.building))
  // Turrets destroyed, and those on a building that fell (they go with it).
  const turretGone = (t: number) => turretsLost.includes(t) || lost.has(Math.floor(t / TURRET.corners))
  const turrets = groundTurrets(before)
  const standing =
    groundBatteries(state, before).filter((i) => !buildingsLost.includes(i)).length * batteryTroops(state, before) +
    turrets.filter((t) => !turretGone(t)).length * TURRET.troops
  const shotDown = turrets.filter((t) => turretsLost.includes(t) && !lost.has(Math.floor(t / TURRET.corners)))
  const surface = before.surface.map((t, i) => {
    if (lost.has(i)) return clearTile(t)
    const gone = shotDown.filter((x) => Math.floor(x / TURRET.corners) === i).reduce((mask, x) => mask | (1 << x % TURRET.corners), 0)
    if (gone === 0) return t
    const left = (t.turrets ?? 0) & ~gone
    const { turrets: _old, ...rest } = t
    return left === 0 ? rest : { ...rest, turrets: left }
  })
  const planet: Planet = lost.size === 0 && shotDown.length === 0 ? before : { ...before, surface }
  const colony = planet.colony!
  const attacker = fleet.owner
  const defender = colony.owner
  const troops = invasionTroops(fleet, state.empires[attacker])
  const won = defendersLeft <= 0 && troopsLeft > 0
  const survivors = Math.floor(Math.max(0, Math.min(troops, troopsLeft)))
  // Survivors crew transports again: Grav Transports first, then Troop Transports, the healthiest of each first.
  const per = modifiersOf(state.empires[attacker]).troopsPerTransport
  const back = new Set<string>()
  let left = survivors + 1e-9
  for (const [type, crew] of [['gravTransport', per * GRAV.troopsShare], ['troopTransport', per]] as const) {
    for (const sh of fleet.ships.filter((x) => x.type === type).sort((a, b) => b.hull - a.hull)) {
      if (left < crew) break
      back.add(sh.id)
      left -= crew
    }
  }
  const crews = back.size
  const ships = fleet.ships.filter((sh) => !isTransport(sh.type) || back.has(sh.id))
  let s = ships.length > 0 ? withFleet(state, { ...fleet, ships }) : withoutFleet(state, fleet.id)
  if (planet !== before) {
    s = withPlanet(s, planet)
    for (const empireId of [attacker, defender]) {
      if (lost.size > 0) s = logEvent(s, empireId, { key: 'log.buildingsDestroyed', params: { planet: planetId, count: lost.size } }, planet.systemId)
      if (shotDown.length > 0) s = logEvent(s, empireId, { key: 'log.turretsDestroyed', params: { planet: planetId, count: shotDown.length } }, planet.systemId)
    }
  }
  const params = { planet: planetId, troops, defenders: Math.floor(defenders), survivors, transports: crews }

  if (won) {
    // Remnant Protocols: the invader keeps everyone.
    const share = modifiersOf(s.empires[attacker]).keepsCapturedPopulation ? 1 : CAPTURED_POPULATION_SHARE
    s = captureColony(s, planet, attacker, colony.population * share)
    s = logEvent(s, attacker, { key: 'log.colonyCaptured', params }, planet.systemId)
    return logEvent(s, defender, { key: 'log.colonyLost', params }, planet.systemId)
  }
  const militiaLeft = Math.max(0, defendersLeft - standing)
  const fallen = Math.max(0, militiaTroops(planet) - militiaLeft) / DEFENDERS_PER_POP
  const population = Math.max(MIN_POPULATION_AFTER_INVASION, colony.population - fallen)
  s = withPlanet(s, { ...planet, colony: { ...colony, population: Math.min(colony.population, population) } })
  s = logEvent(s, attacker, { key: survivors > 0 ? 'log.invasionRetreated' : 'log.invasionFailed', params }, planet.systemId)
  return logEvent(s, defender, { key: 'log.invasionRepelled', params }, planet.systemId)
}
