// The 2D ground battle (when "Simulated ground battles" is off): an invasion fought on the
// planet's surface. Tanks land from the Troop Transports (one per transport), militia rise
// from the population. Like the ship battle (engine.ts) it runs in the UI, outside the
// game's deterministic simulation; what is left of both sides goes back to the game as a
// 'resolveInvasion' command. For speed it updates its own objects in place.
import { batteryTroops, groundBatteries, invasionTroops, militiaTroops } from '../game/combat/combat'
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

export type GroundKind = 'tank' | 'militia' | 'battery'
export type GroundSide = 'invaders' | 'defenders'

/** Per kind: weapon range, speed (units/s), seconds between shots, and size on screen. */
export const GROUND_UNITS: Record<GroundKind, { range: number; speed: number; reload: number; size: number }> = {
  tank: { range: 180, speed: 55, reload: 1.2, size: 13 },
  militia: { range: 160, speed: 40, reload: 0.8, size: 6 },
  // A Defense Battery stays on its tile; its reach is BATTERY_REACH tiles (see inReach), not a range in units.
  battery: { range: 0, speed: 0, reload: 1.5, size: 16 },
}

/**
 * A Defense Battery against militia of the troops it counts as (BATTERY_TROOPS): hit points and damage as multiples of
 * theirs. Tuned so that 2D battles end close to the simulated rule (see the ground tests).
 */
export const BATTERY_STATS = { toughness: 1.5, firepower: 0.1 } as const

export type GroundOrder = { kind: 'move'; x: number; y: number } | { kind: 'hold'; x: number; y: number } | { kind: 'attack'; target: string }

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
  /** A Defense Battery's tile. */
  tile?: number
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
  const unit = (id: string, unitSide: GroundSide, owner: EmpireId, kind: GroundKind, troops: number, x: number, y: number): GroundUnit => ({
    id,
    side: unitSide,
    owner,
    kind,
    x,
    y,
    heading: 0,
    hp: troops * HP_PER_TROOP,
    maxHp: troops * HP_PER_TROOP,
    damage: troops * DPS_PER_TROOP * GROUND_UNITS[kind].reload * (unitSide === 'defenders' ? DEFENDER_FIREPOWER : 1),
    cooldown: GROUND_UNITS[kind].reload * rng.range(0.3, 1),
    order: null,
  })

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
    units.push(battery)
  }

  // Invaders: on the edge (left or right) away from where the buildings are.
  const meanX = posts.reduce((sum, i) => sum + tileCentre({ side }, i).x, 0) / posts.length
  const landX = meanX > ARENA.width / 2 ? 60 : ARENA.width - 60
  const perTransport = modifiersOf(state.empires[fleet.owner]).troopsPerTransport
  const tanks = invasionTroops(fleet, state.empires[fleet.owner]) / perTransport
  for (let i = 0; i < tanks; i++) {
    const row = i % 8
    const column = Math.floor(i / 8)
    const inColumn = Math.min(8, tanks - column * 8)
    const y = (ARENA.height / inColumn) * (row + 0.5)
    const x = landX + (landX < ARENA.width / 2 ? -1 : 1) * column * 40
    const tank = unit(`a${i}`, 'invaders', fleet.owner, 'tank', perTransport, Math.max(20, Math.min(ARENA.width - 20, x)), y)
    tank.heading = landX < ARENA.width / 2 ? 0 : Math.PI
    units.push(tank)
  }

  const playerSide: GroundSide = fleet.owner === me ? 'invaders' : 'defenders'
  return { planetId, planetType: planet.type, seed: planet.id, defender, star: state.systems[planet.systemId].star, playerSide, playerId: me, tiles, side, units, destroyed: [], shots: [], blasts: [], time: 0, liveTiles: batteries, batteryTroops: perBattery, allOut: false, ended: null }
}

/** Whether `unit` can hit `target`: within its range, or for a Defense Battery within BATTERY_REACH tiles of its own. */
function inReach(battle: GroundBattle, unit: GroundUnit, target: GroundUnit): boolean {
  if (unit.kind !== 'battery') return dist(unit, target) <= GROUND_UNITS[unit.kind].range
  const w = ARENA.width / battle.side
  const h = ARENA.height / battle.side
  return Math.hypot((target.x - unit.x) / w, (target.y - unit.y) / h) <= BATTERY_REACH
}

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

/** Moves a unit towards a point, slower on rough ground, turning to face where it goes. */
function drive(battle: GroundBattle, unit: GroundUnit, x: number, y: number, dt: number): void {
  const d = Math.hypot(x - unit.x, y - unit.y)
  if (d < 1e-6) return
  const rough = tileAt(battle, unit.x, unit.y)?.terrain === 'rough'
  const step = Math.min(GROUND_UNITS[unit.kind].speed * dt * (rough ? ROUGH_SLOWDOWN : 1), d)
  unit.heading = Math.atan2(y - unit.y, x - unit.x)
  unit.x += ((x - unit.x) / d) * step
  unit.y += ((y - unit.y) / d) * step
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
      // A turret: turns to its target, never moves.
      if (target) unit.heading = Math.atan2(target.y - unit.y, target.x - unit.x)
    } else if (order?.kind === 'move') {
      drive(battle, unit, order.x, order.y, dt)
      if (dist(unit, order) < 4) unit.order = { kind: 'hold', x: order.x, y: order.y }
    } else if (order?.kind === 'hold') {
      // Stays put and fires at whatever comes in range.
    } else if (target) {
      // Defenders hold their posts until the enemy comes close to the garrison.
      const waiting = unit.side === 'defenders' && !battle.allOut && order === null
      if (!waiting && dist(unit, target) > stats.range * 0.85) drive(battle, unit, target.x, target.y, dt)
      else if (!waiting) unit.heading = Math.atan2(target.y - unit.y, target.x - unit.x)
    }

    unit.cooldown -= dt
    if (unit.cooldown <= 0) {
      const nearest = nearestEnemy(battle, unit)
      const inRange = target && inReach(battle, unit, target) ? target : nearest && inReach(battle, unit, nearest) ? nearest : null
      if (inRange) {
        inRange.hp -= unit.damage
        battle.shots.push({ x1: unit.x, y1: unit.y, x2: inRange.x, y2: inRange.y, kind: unit.kind, owner: unit.owner, age: 0 })
        if (unit.kind !== 'militia') battle.blasts.push({ x: inRange.x, y: inRange.y, size: 5, age: 0.4 })
        unit.cooldown = stats.reload
      }
    }
  }

  // Keep units apart and on the battlefield.
  for (const a of battle.units) {
    // Batteries stand where they were built; others give way to them.
    if (a.kind === 'battery') continue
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
  }

  for (const unit of battle.units) {
    if (unit.hp <= 0) {
      battle.blasts.push({ x: unit.x, y: unit.y, size: GROUND_UNITS[unit.kind].size, age: 0 })
      battle.destroyed.push({ ...unit, hp: 0 })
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
  const units = battle.units.filter((u) => ids.includes(u.id) && u.side === battle.playerSide && u.kind !== 'battery')
  const cols = Math.ceil(Math.sqrt(units.length))
  units.forEach((u, i) => {
    const dx = ((i % cols) - (cols - 1) / 2) * 30
    const dy = (Math.floor(i / cols) - (cols - 1) / 2) * 30
    u.order = { kind: 'move', x: Math.max(12, Math.min(ARENA.width - 12, x + dx)), y: Math.max(12, Math.min(ARENA.height - 12, y + dy)) }
  })
}

export function orderGroundAttack(battle: GroundBattle, ids: readonly string[], target: string): void {
  for (const u of battle.units) if (ids.includes(u.id) && u.side === battle.playerSide && u.kind !== 'battery') u.order = { kind: 'attack', target }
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
export function groundResult(battle: GroundBattle): { troopsLeft: number; defendersLeft: number; batteriesLost: number[] } {
  const left = (side: GroundSide) =>
    battle.units.filter((u) => u.side === side && u.kind !== 'battery').reduce((sum, u) => sum + Math.max(0, u.hp), 0) / HP_PER_TROOP
  const standing = battle.units.filter((u) => u.kind === 'battery').length
  const batteriesLost = battle.destroyed.flatMap((u) => (u.kind === 'battery' && u.tile !== undefined ? [u.tile] : []))
  return { troopsLeft: left('invaders'), defendersLeft: left('defenders') + standing * battle.batteryTroops, batteriesLost }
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
