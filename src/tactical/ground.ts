// The 2D ground battle (when "Simulated ground battles" is off): an invasion fought on the
// planet's surface. Tanks land from the Troop Transports (one per transport), militia rise
// from the population. Like the ship battle (engine.ts) it runs in the UI, outside the
// game's deterministic simulation; what is left of both sides goes back to the game as a
// 'resolveInvasion' command. For speed it updates its own objects in place.
import { batteryTroops, groundBatteries, groundTurrets, militiaTroops } from '../game/combat/combat'
import { TURRET } from '../game/data/buildings'
import { GRAV } from '../game/data/combat'
import { BATTERY_REACH } from '../game/data/combat'
import { modifiersOf } from '../game/economy/modifiers'
import { Rng } from '../game/rng'
import type { BuildingType, EmpireId, GameState, PlanetId, PlanetType, StarType, Terrain } from '../game/types'
import { ARENA, type BattleEnd } from './engine'

/** Hit points per troop: a unit's strength is its troops. */
const HP_PER_TROOP = 10
/** Damage per second per troop of the shooter. */
const DPS_PER_TROOP = 2.5
/**
 * Defenders fight on home ground, from cover: their damage is multiplied by this. Tuned so
 * that 2D battles end close to the simulated rule (troops must outnumber the defenders).
 */
export const DEFENDER_FIREPOWER = 8
/** At most this many militia units; a bigger population makes each one stronger. */
const MAX_MILITIA = 40
/** Defenders without orders hold their posts until an enemy comes this close to any of them; then the whole garrison turns out. */
const ALERT_DISTANCE = 260
/** Rough ground halves a unit's speed. */
const ROUGH_SLOWDOWN = 0.5
/** Units closer than this push each other apart. */
const SPACING = 22
/**
 * Buildings are solid: a circle in the middle of each building's tile, this share of the tile's shorter side across
 * (the drawn building is 0.62). Invaders go round them; defenders garrison them and pass freely. They block shots too,
 * except a Defense Battery's and those at one (tall buildings). A battery destroyed is gone and stops blocking.
 */
const OBSTACLE_SHARE = 0.56
/** How far ahead (battle units) an invader looks for a building in its way. */
const LOOK_AHEAD = 60
/**
 * A Defense Battery's manned turrets, one at each corner of the building. They share its hit points (each holds a
 * share: its crew) and its firepower. Hitting the building spreads the damage over every turret still manned; a single
 * turret can be hit only from close range (this many tiles from the building's edge), and once its share is gone it
 * falls silent. The building falls with the last of them.
 */
export const TURRETS = 4
const TURRET_RANGE = 0.5
/** Where the turrets stand on the building: a share of its drawn half-size, out from the centre on both axes. */
const TURRET_OFFSET = 0.5
/**
 * Every other building can be razed: hit points below a Defense Battery's, so an invader can land, wreck a few and
 * get out. Nobody fires at one on their own: only the player's raze order (a right-click on it). A razed building is
 * gone from the colony, and stops blocking.
 */
export const BUILDING_HP: Record<BuildingType, number> = {
  habitatDome: 80,
  mine: 60,
  tradeHub: 60,
  researchLab: 70,
  shipyard: 100,
  // An unmanned battery (no worker for it) doesn't fire: just a building.
  defenseBattery: 90,
}
/** Retreating costs the invader a share of the troops still standing (the rearguard): rolled for each invasion. */
export const RETREAT_LOSS = { min: 0.1, max: 0.35 } as const
/** How near (battle units) a click must be to a turret to target it rather than the building. */
const TURRET_HIT = 9

export type GroundKind = 'tank' | 'gravTank' | 'militia' | 'battery' | 'turret'
export type GroundSide = 'invaders' | 'defenders'

/** Per kind: weapon range, speed (units/s), seconds between shots, and size on screen. */
export const GROUND_UNITS: Record<GroundKind, { range: number; speed: number; reload: number; size: number }> = {
  tank: { range: 180, speed: 55, reload: 1.2, size: 13 },
  // An anti-gravity tank (the Grav Transport's): faster, over rough ground and buildings alike (see flies).
  gravTank: { range: 180, speed: 55 * GRAV.speed, reload: 1.2, size: 12 },
  militia: { range: 160, speed: 40, reload: 0.8, size: 6 },
  // A Defense Battery stays on its tile; its reach is BATTERY_REACH tiles (see inReach), not a range in units.
  battery: { range: 0, speed: 0, reload: 1.5, size: 16 },
  // A defense turret at a building's corner: an immobile tank (turrets.ts).
  turret: { range: 180, speed: 0, reload: 1.2, size: 8 },
}

/** A unit's weapon range (its own, with its owner's Fire Control). */
const rangeOf = (unit: GroundUnit): number => unit.range ?? GROUND_UNITS[unit.kind].range

/** Units that pass over rough ground and buildings: anti-gravity tanks. */
export const flies = (unit: { kind: GroundKind }): boolean => unit.kind === 'gravTank'

/** Units that never move: Fortresses (batteries) and defense turrets. */
export const isStationary = (unit: { kind: GroundKind }): boolean => unit.kind === 'battery' || unit.kind === 'turret'

/**
 * A Defense Battery against militia of the troops it counts as (BATTERY_TROOPS): hit points and damage as multiples of
 * theirs. Tuned so that 2D battles end close to the simulated rule (see the ground tests).
 */
export const BATTERY_STATS = { toughness: 3, firepower: 0.05 } as const

/** An attack order's target: a unit, or one turret of a Defense Battery (only hit from close range, see TURRET_RANGE). */
export type GroundOrder =
  | { kind: 'move'; x: number; y: number }
  | { kind: 'hold'; x: number; y: number }
  | { kind: 'attack'; target: string; turret?: number }
  /** Raze the building on a tile (the invader's choice only). */
  | { kind: 'raze'; tile: number }

export interface GroundUnit {
  id: string
  side: GroundSide
  owner: EmpireId
  kind: GroundKind
  x: number
  y: number
  heading: number
  hp: number
  maxHp: number
  /** Damage per shot. */
  damage: number
  cooldown: number
  /** The player's order; computer-steered units (and idle player units) have none. */
  order: GroundOrder | null
  /** A Defense Battery's or a defense turret's tile. */
  tile?: number
  /** A defense turret's corner of its building (0 north-west to 3 south-east). */
  corner?: number
  /** Weapon range (GROUND_UNITS' times its owner's Fire Control), and hit points per troop it counts as (for the result). */
  range?: number
  hpPerTroop?: number
  /** A Defense Battery's turrets: each one's share of its hit points (0: silenced), reload and aim. */
  turrets?: { hp: number; cooldown: number; aim: number }[]
  /** The building an invader is going round, and on which side (kept, so it doesn't waver head-on). */
  avoid?: { tile: number; side: number }
}

export interface GroundShot {
  x1: number
  y1: number
  x2: number
  y2: number
  kind: GroundKind
  owner: EmpireId
  age: number
}

export interface GroundTile {
  terrain: Terrain
  building: BuildingType | null
}

/** A building standing in the way: its tile, centre and radius. */
export interface GroundObstacle {
  tile: number
  x: number
  y: number
  r: number
}

/** A building that can be razed (every one but a manned battery, which is a unit): where it is, and its hit points. */
export interface GroundStructure {
  tile: number
  building: BuildingType
  x: number
  y: number
  hp: number
  maxHp: number
}

export interface GroundBattle {
  planetId: PlanetId
  /** The world, for the battlefield's art (docs/GROUND.md): its type, and a seed for the details (the planet's id). */
  planetType: PlanetType
  seed: string
  /** Whose colony it is (its buildings are drawn in their colour and architecture). */
  defender: EmpireId
  /** The system's star, which tints the light on the battlefield. */
  star: StarType
  /** The side the player commands. */
  playerSide: GroundSide
  playerId: EmpireId
  /** The surface, `side` × `side` tiles stretched over the battlefield. */
  tiles: GroundTile[]
  side: number
  units: GroundUnit[]
  destroyed: GroundUnit[]
  shots: GroundShot[]
  blasts: { x: number; y: number; size: number; age: number }[]
  time: number
  /** The colony's staffed Defense Batteries (their tiles: drawn every frame, as they turn and fall), and the troops each counts as. */
  liveTiles: number[]
  batteryTroops: number
  /** The buildings standing (see OBSTACLE_SHARE). */
  obstacles: GroundObstacle[]
  /** The buildings that can be razed, those standing; and the tiles razed so far. */
  structures: GroundStructure[]
  ruins: number[]
  /** The share of its troops the invader loses if it retreats now (RETREAT_LOSS, rolled when it lands). */
  retreatLoss: number
  /** Everyone fights, nobody holds back: once the garrison is alerted, or after "Auto-resolve". */
  allOut: boolean
  ended: BattleEnd | null
}

const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y)

/** The tile under a battlefield point. */
export function tileAt(battle: GroundBattle, x: number, y: number): GroundTile | null {
  const col = Math.floor((x / ARENA.width) * battle.side)
  const row = Math.floor((y / ARENA.height) * battle.side)
  if (col < 0 || row < 0 || col >= battle.side || row >= battle.side) return null
  return battle.tiles[row * battle.side + col]
}

/** Centre of tile `index` on the battlefield. */
export function tileCentre(battle: Pick<GroundBattle, 'side'>, index: number): { x: number; y: number } {
  const w = ARENA.width / battle.side
  const h = ARENA.height / battle.side
  return { x: ((index % battle.side) + 0.5) * w, y: (Math.floor(index / battle.side) + 0.5) * h }
}

/**
 * Sets up the ground battle of a pending invasion: militia garrison the colony's buildings
 * (or spread over open ground if it has none), and the tanks land on the edge farthest
 * from the buildings.
 */
export function createGroundBattle(state: GameState, fleetId: string, planetId: PlanetId, me: EmpireId): GroundBattle {
  const fleet = state.fleets[fleetId as keyof GameState['fleets']]
  const planet = state.planets[planetId]
  const defender = planet.colony!.owner
  const side = Math.round(Math.sqrt(planet.surface.length))
  const tiles = planet.surface.map((t) => ({ terrain: t.terrain, building: t.building }))
  const rng = new Rng(state.tick + planet.orbit * 7919)
  const units: GroundUnit[] = []
  const unit = (id: string, unitSide: GroundSide, owner: EmpireId, kind: GroundKind, troops: number, x: number, y: number): GroundUnit => {
    // The tank upgrades: tanks, grav tanks and turrets of an empire that researched them.
    const mods = modifiersOf(state.empires[owner])
    const upgraded = kind === 'tank' || kind === 'gravTank' || kind === 'turret'
    const hpPerTroop = HP_PER_TROOP * (upgraded ? mods.groundHpMultiplier : 1)
    return {
      id,
      side: unitSide,
      owner,
      kind,
      x,
      y,
      heading: 0,
      hp: troops * hpPerTroop,
      maxHp: troops * hpPerTroop,
      hpPerTroop,
      damage: troops * DPS_PER_TROOP * GROUND_UNITS[kind].reload * (unitSide === 'defenders' ? DEFENDER_FIREPOWER : 1) * (upgraded ? mods.groundDamageMultiplier : 1),
      range: GROUND_UNITS[kind].range * (upgraded ? mods.groundRangeMultiplier : 1),
      cooldown: GROUND_UNITS[kind].reload * rng.range(0.3, 1),
      order: null,
    }
  }

  // Defenders: at the buildings, else anywhere buildable.
  const built = tiles.flatMap((t, i) => (t.building ? [i] : []))
  const posts = built.length > 0 ? built : tiles.flatMap((t, i) => (t.terrain !== 'rough' ? [i] : []))
  const defenders = militiaTroops(planet)
  const militia = Math.min(MAX_MILITIA, Math.max(1, Math.ceil(defenders)))
  const w = ARENA.width / side
  const h = ARENA.height / side
  for (let i = 0; i < militia; i++) {
    const at = tileCentre({ side }, posts[i % posts.length])
    units.push(unit(`d${i}`, 'defenders', defender, 'militia', defenders / militia, at.x + rng.range(-0.35, 0.35) * w, at.y + rng.range(-0.35, 0.35) * h))
  }
  // Staffed Defense Batteries: turrets on their tiles.
  const batteries = groundBatteries(state, planet)
  const perBattery = batteryTroops(state, planet)
  for (const tile of batteries) {
    const at = tileCentre({ side }, tile)
    const battery = unit(`b${tile}`, 'defenders', defender, 'battery', perBattery, at.x, at.y)
    battery.hp = battery.maxHp = battery.maxHp * BATTERY_STATS.toughness
    battery.damage *= BATTERY_STATS.firepower
    battery.heading = Math.atan2(-0.5, 0.62)
    battery.tile = tile
    battery.turrets = Array.from({ length: TURRETS }, () => ({ hp: battery.maxHp / TURRETS, cooldown: battery.cooldown * rng.range(0.5, 1.5), aim: battery.heading }))
    units.push(battery)
  }
  // Defense turrets: immobile tanks at their buildings' corners.
  for (const id of groundTurrets(planet)) {
    const tile = Math.floor(id / TURRET.corners)
    const corner = id % TURRET.corners
    const at = turretPoint({ side }, tileCentre({ side }, tile), corner, 1)
    const gun = unit(`t${id}`, 'defenders', defender, 'turret', TURRET.troops, at.x, at.y)
    gun.tile = tile
    gun.corner = corner
    units.push(gun)
  }

  // Invaders: on the edge (left or right) away from where the buildings are.
  const meanX = posts.reduce((sum, i) => sum + tileCentre({ side }, i).x, 0) / posts.length
  const landX = meanX > ARENA.width / 2 ? 60 : ARENA.width - 60
  // One tank per Troop Transport, then one anti-gravity tank per Grav Transport (fewer troops, fewer hit points).
  const perTransport = modifiersOf(state.empires[fleet.owner]).troopsPerTransport
  const kinds: ('tank' | 'gravTank')[] = [
    ...fleet.ships.filter((sh) => sh.type === 'troopTransport').map(() => 'tank' as const),
    ...fleet.ships.filter((sh) => sh.type === 'gravTransport').map(() => 'gravTank' as const),
  ]
  const tanks = kinds.length
  for (let i = 0; i < tanks; i++) {
    const row = i % 8
    const column = Math.floor(i / 8)
    const inColumn = Math.min(8, tanks - column * 8)
    const y = (ARENA.height / inColumn) * (row + 0.5)
    const x = landX + (landX < ARENA.width / 2 ? -1 : 1) * column * 40
    const grav = kinds[i] === 'gravTank'
    const tank = unit(`a${i}`, 'invaders', fleet.owner, kinds[i], perTransport * (grav ? GRAV.troopsShare : 1), Math.max(20, Math.min(ARENA.width - 20, x)), y)
    if (grav) {
      tank.hp = tank.maxHp = tank.maxHp * GRAV.toughness
      tank.hpPerTroop = tank.hpPerTroop! * GRAV.toughness
    }
    tank.heading = landX < ARENA.width / 2 ? 0 : Math.PI
    units.push(tank)
  }

  const playerSide: GroundSide = fleet.owner === me ? 'invaders' : 'defenders'
  const r = (Math.min(w, h) * OBSTACLE_SHARE) / 2
  const obstacles = built.map((tile) => ({ tile, ...tileCentre({ side }, tile), r }))
  const structures = built.filter((tile) => !batteries.includes(tile)).map((tile) => ({ tile, building: tiles[tile].building!, ...tileCentre({ side }, tile), hp: BUILDING_HP[tiles[tile].building!], maxHp: BUILDING_HP[tiles[tile].building!] }))
  const retreatLoss = rng.range(RETREAT_LOSS.min, RETREAT_LOSS.max)
  return { planetId, planetType: planet.type, seed: planet.id, defender, star: state.systems[planet.systemId].star, playerSide, playerId: me, tiles, side, units, destroyed: [], shots: [], blasts: [], time: 0, liveTiles: batteries, batteryTroops: perBattery, obstacles, structures, ruins: [], retreatLoss, allOut: false, ended: null }
}

/** Whether `unit` can hit `target`: within its range, or for a Defense Battery within BATTERY_REACH tiles of its own. */
function inReach(battle: GroundBattle, unit: GroundUnit, target: GroundUnit): boolean {
  if (unit.kind !== 'battery') return dist(unit, target) <= rangeOf(unit)
  const w = ARENA.width / battle.side
  const h = ARENA.height / battle.side
  return Math.hypot((target.x - unit.x) / w, (target.y - unit.y) / h) <= BATTERY_REACH
}

/** A unit's own radius when it runs into a building. */
const bodyOf = (unit: GroundUnit) => GROUND_UNITS[unit.kind].size * 0.6

/** Whether no building stands between two units (one containing either end doesn't count: the garrison fires out). */
function lineClear(battle: GroundBattle, a: GroundUnit, b: GroundUnit): boolean {
  // Batteries are tall: they fire over everything, and can be fired at over everything.
  if (a.kind === 'battery' || b.kind === 'battery') return true
  return clearBetween(battle, a, b)
}

/** Whether no building stands between two points (one containing either end doesn't count). */
function clearBetween(battle: GroundBattle, a: { x: number; y: number }, b: { x: number; y: number }): boolean {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const length2 = dx * dx + dy * dy
  for (const o of battle.obstacles) {
    if (dist(a, o) < o.r || dist(b, o) < o.r) continue
    const t = length2 > 0 ? Math.max(0, Math.min(1, ((o.x - a.x) * dx + (o.y - a.y) * dy) / length2)) : 0
    if (Math.hypot(a.x + dx * t - o.x, a.y + dy * t - o.y) < o.r) return false
  }
  return true
}

/** Whether `unit` can fire at `target` now: within reach, with a clear line. */
const canHit = (battle: GroundBattle, unit: GroundUnit, target: GroundUnit) => inReach(battle, unit, target) && lineClear(battle, unit, target)

/** The nearest enemy (for a Defense Battery, the nearest within its reach). */
function nearestEnemy(battle: GroundBattle, unit: GroundUnit): GroundUnit | null {
  let best: GroundUnit | null = null
  let bestDist = Infinity
  for (const other of battle.units) {
    if (other.side === unit.side) continue
    if (unit.kind === 'battery' && !inReach(battle, unit, other)) continue
    const d = dist(unit, other)
    if (d < bestDist) [best, bestDist] = [other, d]
  }
  return best
}

/**
 * Where turret `i` of a battery stands (it is drawn there too); with `offset` 1, a defense turret at corner `i` of
 * the building at that point.
 */
export function turretPoint(battle: Pick<GroundBattle, 'side'>, battery: { x: number; y: number }, i: number, offset = TURRET_OFFSET): { x: number; y: number } {
  const half = ((Math.min(ARENA.width, ARENA.height) / battle.side) * 0.62) / 2
  const k = half * offset
  return { x: battery.x + (i % 2 ? k : -k), y: battery.y + (i < 2 ? -k : k) }
}

/** Whether a unit is close enough to a battery to pick off its turrets one by one. */
function closeTo(battle: GroundBattle, unit: GroundUnit, battery: GroundUnit): boolean {
  const r = (Math.min(ARENA.width / battle.side, ARENA.height / battle.side) * OBSTACLE_SHARE) / 2
  return dist(unit, battery) <= r + TURRET_RANGE * Math.min(ARENA.width / battle.side, ARENA.height / battle.side)
}

/** The battery's manned turret nearest a unit, if any. */
function nearestTurret(battle: GroundBattle, unit: GroundUnit, battery: GroundUnit): number | undefined {
  let best: number | undefined
  let bestDist = Infinity
  battery.turrets?.forEach((t, i) => {
    if (t.hp <= 0) return
    const d = dist(unit, turretPoint(battle, battery, i))
    if (d < bestDist) [best, bestDist] = [i, d]
  })
  return best
}

/**
 * Deals damage to a unit. A battery's turret takes it alone (from close range); the building spreads it over every
 * turret still manned. A battery's hit points are its turrets' together.
 */
export function dealDamage(battle: GroundBattle, attacker: GroundUnit, target: GroundUnit, amount: number, turret?: number): void {
  if (!target.turrets) {
    target.hp -= amount
    return
  }
  const manned = target.turrets.filter((t) => t.hp > 0)
  if (turret !== undefined && target.turrets[turret]?.hp > 0 && closeTo(battle, attacker, target)) {
    target.turrets[turret].hp -= amount
  } else {
    // Spread evenly; what a turret can't take passes on to the others.
    let left = amount
    let open = manned
    while (left > 1e-9 && open.length > 0) {
      const each = left / open.length
      left = 0
      for (const t of open) {
        const taken = Math.min(t.hp, each)
        t.hp -= taken
        left += each - taken
      }
      open = open.filter((t) => t.hp > 1e-9)
    }
  }
  for (const t of target.turrets) if (t.hp < 1e-9) t.hp = 0
  target.hp = target.turrets.reduce((sum, t) => sum + t.hp, 0)
}

/** A building falls: gone, no longer in the way, and its tile a ruin. */
function raze(battle: GroundBattle, structure: GroundStructure): void {
  battle.structures = battle.structures.filter((st) => st !== structure)
  battle.obstacles = battle.obstacles.filter((o) => o.tile !== structure.tile)
  battle.ruins.push(structure.tile)
  battle.blasts.push({ x: structure.x, y: structure.y, size: 18, age: 0 })
  // Its defense turrets fall with it.
  for (const u of battle.units) if (u.kind === 'turret' && u.tile === structure.tile) u.hp = 0
}

/** The nearest enemy it can fire at now (within reach, a clear line), if any. */
function nearestInSight(battle: GroundBattle, unit: GroundUnit): GroundUnit | null {
  let best: GroundUnit | null = null
  let bestDist = Infinity
  for (const other of battle.units) {
    if (other.side === unit.side || !canHit(battle, unit, other)) continue
    const d = dist(unit, other)
    if (d < bestDist) [best, bestDist] = [other, d]
  }
  return best
}

/** Moves a unit towards a point, slower on rough ground, turning to face where it goes. */
function drive(battle: GroundBattle, unit: GroundUnit, x: number, y: number, dt: number): void {
  const d = Math.hypot(x - unit.x, y - unit.y)
  if (d < 1e-6) return
  const rough = !flies(unit) && tileAt(battle, unit.x, unit.y)?.terrain === 'rough'
  const step = Math.min(GROUND_UNITS[unit.kind].speed * dt * (rough ? ROUGH_SLOWDOWN : 1), d)
  let dirX = (x - unit.x) / d
  let dirY = (y - unit.y) / d
  // Invaders steer round the nearest building in their way: along its edge, on the side they were heading for.
  if (unit.side === 'invaders' && !flies(unit)) {
    const body = bodyOf(unit)
    let blocker: GroundObstacle | null = null
    let blockerAt = Infinity
    for (const o of battle.obstacles) {
      const along = (o.x - unit.x) * dirX + (o.y - unit.y) * dirY
      if (along <= 0 || along > Math.min(d, LOOK_AHEAD) + o.r) continue
      const off = Math.abs((o.x - unit.x) * dirY - (o.y - unit.y) * dirX)
      // Not if the destination is inside it (it then stops at its edge).
      if (off < o.r + body && along < blockerAt && Math.hypot(x - o.x, y - o.y) > o.r) [blocker, blockerAt] = [o, along]
    }
    if (blocker) {
      const toX = blocker.x - unit.x
      const toY = blocker.y - unit.y
      if (unit.avoid?.tile !== blocker.tile) unit.avoid = { tile: blocker.tile, side: toX * dirY - toY * dirX >= 0 ? 1 : -1 }
      const side = unit.avoid.side
      const length = Math.hypot(toX, toY) || 1
      dirX = (side * toY) / length
      dirY = (-side * toX) / length
    } else unit.avoid = undefined
  }
  unit.heading = Math.atan2(dirY, dirX)
  unit.x += dirX * step
  unit.y += dirY * step
}

/** Keeps an invader out of the buildings: pushed back to the edge of any it overlaps. */
function keepOut(battle: GroundBattle, unit: GroundUnit): void {
  if (unit.side !== 'invaders' || flies(unit)) return
  const body = bodyOf(unit)
  for (const o of battle.obstacles) {
    const d = dist(unit, o)
    const min = o.r + body
    if (d >= min) continue
    if (d < 1e-6) {
      unit.x = o.x + min
      continue
    }
    unit.x = o.x + ((unit.x - o.x) / d) * min
    unit.y = o.y + ((unit.y - o.y) / d) * min
  }
}

/** Whether a unit has got as far as it can towards a point: there, or at the edge of the building it lies in. */
function arrived(battle: GroundBattle, unit: GroundUnit, x: number, y: number): boolean {
  if (Math.hypot(unit.x - x, unit.y - y) < 4) return true
  if (unit.side !== 'invaders' || flies(unit)) return false
  return battle.obstacles.some((o) => Math.hypot(x - o.x, y - o.y) <= o.r && dist(unit, o) <= o.r + bodyOf(unit) + 4)
}

/** Advances the battle by `dt` seconds. */
export function updateGroundBattle(battle: GroundBattle, dt: number): void {
  if (battle.ended) return
  battle.time += dt
  const byId = new Map(battle.units.map((u) => [u.id, u]))
  const invaders = battle.units.filter((u) => u.side === 'invaders')
  const alerted =
    battle.allOut || battle.units.some((d) => d.side === 'defenders' && invaders.some((a) => dist(a, d) <= ALERT_DISTANCE))
  if (alerted) battle.allOut = true

  for (const unit of battle.units) {
    const stats = GROUND_UNITS[unit.kind]
    const order = unit.order
    let target: GroundUnit | null = order?.kind === 'attack' ? (byId.get(order.target) ?? null) : null
    if (order?.kind === 'attack' && !target) unit.order = null
    target ??= nearestEnemy(battle, unit)

    if (unit.kind === 'battery') {
      // Its turrets: each manned one turns to the nearest invader in reach and fires its share.
      const share = unit.damage / TURRETS
      unit.turrets?.forEach((turret, i) => {
        if (turret.hp <= 0) return
        const from = turretPoint(battle, unit, i)
        const aimAt = nearestEnemy(battle, unit)
        if (aimAt) turret.aim = Math.atan2(aimAt.y - from.y, aimAt.x - from.x)
        turret.cooldown -= dt
        if (turret.cooldown > 0 || !aimAt) return
        dealDamage(battle, unit, aimAt, share)
        battle.shots.push({ x1: from.x, y1: from.y, x2: aimAt.x, y2: aimAt.y, kind: unit.kind, owner: unit.owner, age: 0 })
        battle.blasts.push({ x: aimAt.x, y: aimAt.y, size: 5, age: 0.4 })
        turret.cooldown = stats.reload
      })
      if (target) unit.heading = Math.atan2(target.y - unit.y, target.x - unit.x)
      continue
    } else if (order?.kind === 'raze') {
      // To the building, until in range with a clear line; then it fires at nothing else until the building falls.
      const structure = battle.structures.find((st) => st.tile === order.tile)
      if (!structure) unit.order = null
      else if (dist(unit, structure) > rangeOf(unit) * 0.85 || !clearBetween(battle, unit, structure)) drive(battle, unit, structure.x, structure.y, dt)
      else unit.heading = Math.atan2(structure.y - unit.y, structure.x - unit.x)
    } else if (order?.kind === 'move') {
      drive(battle, unit, order.x, order.y, dt)
      if (arrived(battle, unit, order.x, order.y)) unit.order = { kind: 'hold', x: order.x, y: order.y }
    } else if (order?.kind === 'hold') {
      // Stays put and fires at whatever comes in range.
    } else if (target) {
      // Defenders hold their posts until the enemy comes close to the garrison.
      const waiting = unit.side === 'defenders' && !battle.allOut && order === null
      // Closer while out of range, or without a clear line (it goes round what is in the way), or right up to a
      // battery whose turret it was told to pick off.
      const closeIn = order?.kind === 'attack' && order.turret !== undefined && target.turrets && !closeTo(battle, unit, target)
      if (!waiting && (closeIn || dist(unit, target) > rangeOf(unit) * 0.85 || !lineClear(battle, unit, target))) drive(battle, unit, target.x, target.y, dt)
      else if (!waiting) unit.heading = Math.atan2(target.y - unit.y, target.x - unit.x)
    }

    unit.cooldown -= dt
    const razing = order?.kind === 'raze' ? battle.structures.find((st) => st.tile === order.tile) : undefined
    if (unit.cooldown <= 0 && razing && dist(unit, razing) <= rangeOf(unit) && clearBetween(battle, unit, razing)) {
      battle.shots.push({ x1: unit.x, y1: unit.y, x2: razing.x, y2: razing.y, kind: unit.kind, owner: unit.owner, age: 0 })
      if (unit.kind !== 'militia') battle.blasts.push({ x: razing.x, y: razing.y, size: 5, age: 0.4 })
      unit.cooldown = stats.reload
      razing.hp -= unit.damage
      if (razing.hp <= 0) raze(battle, razing)
      continue
    }
    if (unit.cooldown <= 0) {
      const inRange = target && canHit(battle, unit, target) ? target : nearestInSight(battle, unit)
      if (inRange) {
        // At a battery: the turret it was told to hit, else from close range the nearest manned one, else the building.
        const ordered = order?.kind === 'attack' && order.target === inRange.id ? order.turret : undefined
        const turret = inRange.turrets ? (ordered !== undefined && inRange.turrets[ordered]?.hp > 0 ? ordered : closeTo(battle, unit, inRange) ? nearestTurret(battle, unit, inRange) : undefined) : undefined
        dealDamage(battle, unit, inRange, unit.damage, turret)
        if (turret !== undefined && closeTo(battle, unit, inRange)) {
          const at = turretPoint(battle, inRange, turret)
          battle.shots.push({ x1: unit.x, y1: unit.y, x2: at.x, y2: at.y, kind: unit.kind, owner: unit.owner, age: 0 })
          if (unit.kind !== 'militia') battle.blasts.push({ x: at.x, y: at.y, size: 5, age: 0.4 })
          unit.cooldown = stats.reload
          continue
        }
        battle.shots.push({ x1: unit.x, y1: unit.y, x2: inRange.x, y2: inRange.y, kind: unit.kind, owner: unit.owner, age: 0 })
        if (unit.kind !== 'militia') battle.blasts.push({ x: inRange.x, y: inRange.y, size: 5, age: 0.4 })
        unit.cooldown = stats.reload
      }
    }
  }

  // Keep units apart and on the battlefield.
  for (const a of battle.units) {
    // Batteries and turrets stand where they were built; others give way to them.
    if (isStationary(a)) continue
    for (const b of battle.units) {
      if (a === b) continue
      const d = dist(a, b)
      const min = SPACING + (GROUND_UNITS[a.kind].size + GROUND_UNITS[b.kind].size) / 3
      if (d > 0 && d < min) {
        const push = ((min - d) / d) * 0.25
        a.x += (a.x - b.x) * push
        a.y += (a.y - b.y) * push
      }
    }
    a.x = Math.max(12, Math.min(ARENA.width - 12, a.x))
    a.y = Math.max(12, Math.min(ARENA.height - 12, a.y))
    keepOut(battle, a)
  }

  for (const unit of battle.units) {
    if (unit.hp <= 0) {
      battle.blasts.push({ x: unit.x, y: unit.y, size: GROUND_UNITS[unit.kind].size, age: 0 })
      battle.destroyed.push({ ...unit, hp: 0 })
      // A destroyed battery is gone: nothing stands in the way there any more.
      if (unit.kind === 'battery') battle.obstacles = battle.obstacles.filter((o) => o.tile !== unit.tile)
    }
  }
  battle.units = battle.units.filter((u) => u.hp > 0)

  for (const shot of battle.shots) shot.age += dt
  for (const blast of battle.blasts) blast.age += dt
  battle.shots = battle.shots.filter((s) => s.age < 0.2)
  battle.blasts = battle.blasts.filter((b) => b.age < 0.8)

  battle.ended = groundEndOf(battle)
}

/** Over when one side has nobody left standing. */
function groundEndOf(battle: GroundBattle): BattleEnd | null {
  const mine = battle.units.some((u) => u.side === battle.playerSide)
  const theirs = battle.units.some((u) => u.side !== battle.playerSide)
  if (!mine) return theirs ? 'defeat' : 'draw'
  return theirs ? null : 'victory'
}

/** Player orders: move to a point (spread around it), or attack an enemy unit. */
export function orderGroundMove(battle: GroundBattle, ids: readonly string[], x: number, y: number): void {
  const units = battle.units.filter((u) => ids.includes(u.id) && u.side === battle.playerSide && !isStationary(u))
  const cols = Math.ceil(Math.sqrt(units.length))
  units.forEach((u, i) => {
    const dx = ((i % cols) - (cols - 1) / 2) * 30
    const dy = (Math.floor(i / cols) - (cols - 1) / 2) * 30
    u.order = { kind: 'move', x: Math.max(12, Math.min(ARENA.width - 12, x + dx)), y: Math.max(12, Math.min(ARENA.height - 12, y + dy)) }
  })
}

/** Player orders: raze the building on a tile (the invader only). */
export function orderGroundRaze(battle: GroundBattle, ids: readonly string[], tile: number): void {
  if (battle.playerSide !== 'invaders' || !battle.structures.some((st) => st.tile === tile)) return
  for (const u of battle.units) if (ids.includes(u.id) && u.side === 'invaders' && !isStationary(u)) u.order = { kind: 'raze', tile }
}

/** The building that can be razed under a battlefield point, if any (its tile). */
export function groundStructureAt(battle: GroundBattle, x: number, y: number): number | null {
  const at = battle.obstacles.find((o) => Math.hypot(o.x - x, o.y - y) <= o.r)
  return at && battle.structures.some((st) => st.tile === at.tile) ? at.tile : null
}

export function orderGroundAttack(battle: GroundBattle, ids: readonly string[], target: string, turret?: number): void {
  for (const u of battle.units) {
    if (ids.includes(u.id) && u.side === battle.playerSide && !isStationary(u)) u.order = turret === undefined ? { kind: 'attack', target } : { kind: 'attack', target, turret }
  }
}

/** Fights the rest of the battle out, everyone on their own and nobody holding back. */
export function autoResolveGround(battle: GroundBattle, maxSeconds = 900): void {
  battle.allOut = true
  for (const u of battle.units) u.order = null
  while (!battle.ended && battle.time < maxSeconds) updateGroundBattle(battle, 0.1)
  if (!battle.ended) battle.ended = 'draw'
}

/**
 * What the game needs to settle the invasion: the troops left on each side (a battery still standing counts in full),
 * and the Defense Batteries destroyed (their tiles).
 */
export function groundResult(battle: GroundBattle): { troopsLeft: number; defendersLeft: number; buildingsLost: number[]; turretsLost: number[] } {
  const left = (side: GroundSide) =>
    // Troops from hit points (each unit's own per troop: grav tanks' toughness, the tank upgrades).
    battle.units.filter((u) => u.side === side && u.kind !== 'battery').reduce((sum, u) => sum + Math.max(0, u.hp) / (u.hpPerTroop ?? HP_PER_TROOP), 0)
  const standing = battle.units.filter((u) => u.kind === 'battery').length
  const batteriesLost = battle.destroyed.flatMap((u) => (u.kind === 'battery' && u.tile !== undefined ? [u.tile] : []))
  // Defense turrets destroyed (tile × TURRET.corners + corner); a standing one counts in the defenders left by its hit points.
  const turretsLost = battle.destroyed.flatMap((u) => (u.kind === 'turret' && u.tile !== undefined && u.corner !== undefined ? [u.tile * TURRET.corners + u.corner] : []))
  return { troopsLeft: left('invaders'), defendersLeft: left('defenders') + standing * battle.batteryTroops, buildingsLost: [...batteriesLost, ...battle.ruins], turretsLost }
}

/** The result of retreating now: the same, less the rearguard (`retreatLoss` of the troops standing). */
export function retreatResult(battle: GroundBattle): ReturnType<typeof groundResult> {
  const result = groundResult(battle)
  return { ...result, troopsLeft: result.troopsLeft * (1 - battle.retreatLoss) }
}

/** What an attack order at a battlefield point would target: a battery's manned turret under it, else the unit there. */
export function groundTargetAt(battle: GroundBattle, x: number, y: number): { unit: GroundUnit; turret?: number } | null {
  for (const u of battle.units) {
    const turret = u.turrets?.findIndex((t, i) => t.hp > 0 && Math.hypot(turretPoint(battle, u, i).x - x, turretPoint(battle, u, i).y - y) <= TURRET_HIT)
    if (turret !== undefined && turret >= 0) return { unit: u, turret }
  }
  const unit = groundUnitAt(battle, x, y)
  return unit ? { unit } : null
}

/** The unit under a battlefield point, if any. */
export function groundUnitAt(battle: GroundBattle, x: number, y: number): GroundUnit | null {
  let best: GroundUnit | null = null
  let bestDist = Infinity
  for (const u of battle.units) {
    const d = dist(u, { x, y })
    if (d <= GROUND_UNITS[u.kind].size + 8 && d < bestDist) [best, bestDist] = [u, d]
  }
  return best
}
