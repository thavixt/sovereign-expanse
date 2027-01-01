// The 2D ship battle (when "Simulated fleet battles" is off). A small real-time simulation
// that runs in the UI, outside the game's deterministic simulation: the player gives orders,
// the computer steers everyone else, and the final hull of each ship goes back to the game
// as a 'resolveBattle' command. For speed it updates its own objects in place.
import { damageAgainst, isStationary, SHIPS } from '../game/data/ships'
import { battleSpeed, maxHull, shipAttack } from '../game/economy/modifiers'
import { atWar, pairKey } from '../game/diplomacy/relations'
import { fleetsAt } from '../game/state'
import type { EmpireId, GameState, ShipId, ShipType, SpaceTerrain, SystemId } from '../game/types'
import { Rng, seedFromString } from '../game/rng'
import { TICKS_PER_DAY } from '../game/data/time'
import { gunMounts, SHIP_SIZE } from './shipShapes'

/** The battlefield, in its own units (the view scales it to the screen). */
export const ARENA = { width: 1200, height: 720 } as const

/** Ship speed on the battlefield: units per second per lane-per-day. */
const SPEED_SCALE = 400
/** Seconds between shots. */
const FIRE_INTERVAL = 1
/** Damage per shot, as a share of the ship's daily attack in the simulated battles. */
const DAMAGE_PER_SHOT = 0.6
/** Weapon range by ship type (unarmed ships have none). */
/**
 * Guns a ship fires each volley, each at its own target in range (the nearest ones, the ordered one first), its shot's
 * damage split between them: big ships spread their fire. One for the rest.
 */
export const GUNS: Partial<Record<ShipType, number>> = { cruiser: 2, battleship: 3, spaceBase: 4 }
/** Seconds between a volley's guns firing (a ripple, not one flash). */
export const GUN_STAGGER = 0.08
export const RANGE: Partial<Record<ShipType, number>> = { frigate: 230, destroyer: 240, cruiser: 270, monitor: 250, battleship: 300, spaceBase: 680 }
/** In a nebula: weapon ranges shrink to this share (sensors are blind there)… */
export const NEBULA_RANGE = 0.75
/** …and the ships that lay in wait there (stopped for a day or more) hit this much harder for the first seconds. */
export const AMBUSH = { damage: 1.5, seconds: 8 }
/** In an asteroid field: how many rocks, and the share of damage a ship among them takes (cover). */
const ROCKS = 10
/** How fast rocks drift (battle units a second) and turn (radians a second, either way): slowly, cover opens and closes. */
const ROCK_DRIFT = { min: 4, max: 10 } as const
const ROCK_SPIN = 0.15
/** The band of the battlefield the rocks drift in (shares of its width). */
const ROCK_BAND = { from: 0.25, to: 0.75 } as const
/** How far ahead a ship looks for a rock in its way. */
const ROCK_LOOK_AHEAD = 90
/** A nebula's hiding clouds reach this far past the outermost ship lying in wait, and are at least this wide. */
const CLOUD_MARGIN = 80
const CLOUD_MIN = 170
/** A ship hidden in a nebula's clouds that fires is seen (and can be targeted) this many seconds after each shot. */
export const REVEAL_SECONDS = 3
export const ROCK_COVER = 0.5

/** Unarmed ships keep at least this far from armed enemies. */
const FLEE_DISTANCE = 320
/** Ships closer than this push each other apart. */
const SPACING = 26

export type Order = { kind: 'move'; x: number; y: number } | { kind: 'hold'; x: number; y: number } | { kind: 'attack'; target: ShipId }

export interface Unit {
  id: ShipId
  owner: EmpireId
  type: ShipType
  x: number
  y: number
  /** Facing, in radians (0 = right). */
  heading: number
  hull: number
  maxHull: number
  /** Damage per shot, before its bonus against the target's size (SHIPS[…].damageVs). */
  damage: number
  range: number
  speed: number
  cooldown: number
  /** The player's order; computer-steered units (and idle player units) have none. */
  order: Order | null
  /** Its guns (GUNS), where they sit on the hull (gunMounts), and the beams of a volley still to fire (battle time). */
  guns: number
  mounts: readonly (readonly [number, number])[]
  volley: { target: ShipId; at: number; gun: number }[]
  /** The rock it is going round, and on which side (kept, so it doesn't waver head-on). */
  avoid?: { rock: number; side: number }
}

export interface Shot {
  /** The shooter's size on screen (SHIP_SIZE): big ships sound heavier. */
  size: number
  x1: number
  y1: number
  x2: number
  y2: number
  owner: EmpireId
  age: number
  /** Which gun of its volley fired it (0: the first; the rest sound softer). */
  volley?: number
}

export interface Blast {
  x: number
  y: number
  size: number
  age: number
}

export type BattleEnd = 'victory' | 'defeat' | 'draw'

/**
 * A rock of an asteroid field on the battlefield: ships can't pass through it and lasers can't pass it; ships right
 * beside one are in cover. It drifts slowly (`vx`, `vy` units a second) and turns (`spin` radians a second); `id`
 * keeps its shape as it moves.
 */
export interface Rock {
  id: number
  x: number
  y: number
  r: number
  vx: number
  vy: number
  angle: number
  spin: number
}

/** A dense cloud of a nebula, where ships lying in wait hide (see TacticalBattle.hidden). */
export interface Cloud {
  x: number
  y: number
  r: number
}

export interface TacticalBattle {
  systemId: SystemId
  /** The system's nebula or asteroid field, if any. */
  terrain?: SpaceTerrain
  /** An asteroid field's rocks. */
  rocks: Rock[]
  /** Ships lying in wait in a nebula (stopped there a day or more): they strike first. */
  ambushers: ShipId[]
  /** A nebula's dense clouds round where the ships lying in wait start. */
  clouds: Cloud[]
  /** Ships lying in wait still inside those clouds: no enemy sees or targets them until they leave (then for good). */
  hidden: ShipId[]
  /** Hidden ships that fired lately: seen until this battle time (REVEAL_SECONDS after their last shot). */
  exposed: Partial<Record<ShipId, number>>
  playerId: EmpireId
  /** Pairs of empires here at war with each other (`pairKey`): only they fight. */
  wars: string[]
  units: Unit[]
  /** Ships destroyed so far (they keep hull 0 in the result). */
  destroyed: Unit[]
  shots: Shot[]
  blasts: Blast[]
  time: number
  ended: BattleEnd | null
}

const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y)

/**
 * Sets up the battle from the ships stopped in the system: the player's (`me`, the device's empire) on the left, each
 * other empire's in its own group on the right, armed ships in front.
 */
export function createBattle(state: GameState, systemId: SystemId, me: EmpireId): TacticalBattle {
  const terrain = state.systems[systemId].terrain
  const present = new Map<EmpireId, { id: ShipId; type: ShipType; hull: number }[]>()
  const ambushers: ShipId[] = []
  for (const fleet of fleetsAt(state, systemId)) {
    if (terrain === 'nebula' && (fleet.arrivedAt === undefined || state.tick - fleet.arrivedAt >= TICKS_PER_DAY)) ambushers.push(...fleet.ships.map((ship) => ship.id))
    const list = present.get(fleet.owner) ?? []
    list.push(...fleet.ships)
    present.set(fleet.owner, list)
  }
  // Only empires at war with someone here take part (a bystander at peace with all stays out).
  const owners = [...present.keys()]
  const wars = owners.flatMap((a) => owners.filter((b) => a < b && atWar(state, a, b)).map((b) => pairKey(a, b)))
  const byOwner = new Map([...present].filter(([id]) => owners.some((other) => atWar(state, id, other))))
  const playerId = me
  const others = [...byOwner.keys()].filter((id) => id !== playerId)
  const units: Unit[] = []
  const place = (owner: EmpireId, ships: { id: ShipId; type: ShipType; hull: number }[], x0: number, y0: number, y1: number, facing: number) => {
    // Armed ships in the front column (towards the enemy), the rest behind; space bases (long guns, no engines, and big)
    // in a column of their own behind them all.
    const sorted = [...ships].filter((s) => !isStationary(s.type)).sort((a, b) => Number(SHIPS[b.type].attack > 0) - Number(SHIPS[a.type].attack > 0) || a.id.localeCompare(b.id))
    const bases = ships.filter((s) => isStationary(s.type)).sort((a, b) => a.id.localeCompare(b.id))
    const perColumn = Math.max(1, Math.floor((y1 - y0) / 40))
    const columns = Math.ceil(sorted.length / perColumn)
    const empire = state.empires[owner]
    const unit = (ship: { id: ShipId; type: ShipType; hull: number }, x: number, y: number, i: number): Unit => ({
      id: ship.id,
      owner,
      type: ship.type,
      x,
      y,
      heading: facing,
      hull: ship.hull,
      maxHull: maxHull(ship.type, empire),
      damage: shipAttack(ship.type, empire) * DAMAGE_PER_SHOT,
      range: (RANGE[ship.type] ?? 0) * (terrain === 'nebula' ? NEBULA_RANGE : 1),
      speed: battleSpeed(ship.type, empire) * SPEED_SCALE,
      cooldown: FIRE_INTERVAL * (0.3 + 0.7 * (i % 3) / 3),
      order: null,
      guns: GUNS[ship.type] ?? 1,
      mounts: gunMounts(ship.type, empire.species, GUNS[ship.type] ?? 1),
      volley: [],
    })
    sorted.forEach((ship, i) => {
      const column = Math.floor(i / perColumn)
      const row = i % perColumn
      const inColumn = Math.min(perColumn, sorted.length - column * perColumn)
      const spacing = (y1 - y0) / inColumn
      units.push(unit(ship, x0 - Math.cos(facing) * column * 45, y0 + spacing * (row + 0.5), i))
    })
    // Clear of the last column by a base's size, but never off the battlefield.
    const back = Math.min(x0 - 20 - SHIP_SIZE.spaceBase, Math.max(0, columns - 1) * 45 + SHIP_SIZE.spaceBase + 20)
    // Where the band is too narrow for them side by side (several enemies share the right edge), every other one sits further forward.
    const crowded = (y1 - y0) / bases.length < SHIP_SIZE.spaceBase * 2.2
    bases.forEach((ship, i) => {
      const x = back - (crowded && i % 2 === 1 ? SHIP_SIZE.spaceBase * 1.8 : 0)
      units.push(unit(ship, x0 - Math.cos(facing) * x, y0 + ((y1 - y0) / bases.length) * (i + 0.5), i))
    })
  }
  place(playerId, byOwner.get(playerId) ?? [], 240, 80, ARENA.height - 80, 0)
  others.forEach((owner, i) => {
    const band = (ARENA.height - 120) / others.length
    place(owner, byOwner.get(owner)!, ARENA.width - 240, 60 + band * i, 60 + band * (i + 1), Math.PI)
  })
  // An asteroid field's rocks: across the middle, where the lines meet, shaped from the system's id.
  const rng = new Rng(seedFromString(`${systemId}:rocks`))
  const rocks: Rock[] =
    terrain === 'asteroids'
      ? Array.from({ length: ROCKS }, (_, id) => {
          const heading = rng.range(0, Math.PI * 2)
          const speed = rng.range(ROCK_DRIFT.min, ROCK_DRIFT.max)
          return { id, x: rng.range(ARENA.width * 0.3, ARENA.width * 0.7), y: rng.range(70, ARENA.height - 70), r: rng.range(22, 46), vx: Math.cos(heading) * speed, vy: Math.sin(heading) * speed, angle: rng.range(0, Math.PI * 2), spin: rng.range(-ROCK_SPIN, ROCK_SPIN) }
        })
      : []
  // A nebula: the ships lying in wait hide in dense clouds round where each side of them starts.
  const lurking = terrain === 'nebula' ? ambushers.filter((id) => units.some((u) => u.id === id)) : []
  const clouds: Cloud[] = [...new Set(units.filter((u) => lurking.includes(u.id)).map((u) => u.owner))].map((owner) => {
    const mine = units.filter((u) => u.owner === owner && lurking.includes(u.id))
    const x = mine.reduce((sum, u) => sum + u.x, 0) / mine.length
    const y = mine.reduce((sum, u) => sum + u.y, 0) / mine.length
    return { x, y, r: Math.max(CLOUD_MIN, ...mine.map((u) => dist(u, { x, y }) + CLOUD_MARGIN)) }
  })
  return { systemId, playerId, terrain, rocks, ambushers: terrain === 'nebula' ? ambushers : [], clouds, hidden: lurking, exposed: {}, wars, units, destroyed: [], shots: [], blasts: [], time: 0, ended: null }
}

/** Whether a ship is among an asteroid field's rocks (in cover). */
export const inCover = (battle: Pick<TacticalBattle, 'rocks'>, unit: { x: number; y: number }): boolean => battle.rocks.some((rock) => dist(unit, rock) <= rock.r + 12)

const isArmed = (u: Unit) => u.damage > 0
const hostile = (battle: TacticalBattle, a: Unit, b: Unit) => a.owner !== b.owner && battle.wars.includes(pairKey(a.owner, b.owner))
/** Whether an enemy can see (and so target) a ship: not while it hides in a nebula's clouds, unless it fired lately. */
export const seen = (battle: Pick<TacticalBattle, 'hidden' | 'exposed' | 'time'>, u: { id: ShipId }): boolean =>
  !battle.hidden.includes(u.id) || (battle.exposed[u.id] ?? -Infinity) > battle.time
/** A ship's own radius when it runs into a rock. */
const bodyOf = (u: Unit) => SHIP_SIZE[u.type] * 0.6

/** Whether no rock stands between two points (a rock either end lies in doesn't count). */
export function lineClear(battle: Pick<TacticalBattle, 'rocks'>, a: { x: number; y: number }, b: { x: number; y: number }): boolean {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const length2 = dx * dx + dy * dy
  for (const rock of battle.rocks) {
    if (dist(a, rock) < rock.r || dist(b, rock) < rock.r) continue
    const t = length2 > 0 ? Math.max(0, Math.min(1, ((rock.x - a.x) * dx + (rock.y - a.y) * dy) / length2)) : 0
    if (Math.hypot(a.x + dx * t - rock.x, a.y + dy * t - rock.y) < rock.r * 0.85) return false
  }
  return true
}

function nearestHostile(battle: TacticalBattle, unit: Unit, onlyArmed = false): Unit | null {
  let best: Unit | null = null
  let bestDist = Infinity
  for (const other of battle.units) {
    if (!hostile(battle, unit, other) || !seen(battle, other) || (onlyArmed && !isArmed(other))) continue
    const d = dist(unit, other)
    if (d < bestDist) [best, bestDist] = [other, d]
  }
  return best
}

/**
 * Moves a unit towards a point (or away from it, with a negative step), turning to face where it goes; round the
 * nearest rock in its way, along its edge, on the side it chose.
 */
function steer(unit: Unit, x: number, y: number, step: number, rocks: readonly Rock[] = []): void {
  const d = Math.hypot(x - unit.x, y - unit.y)
  if (d < 1e-6) return
  const move = Math.min(Math.abs(step), d)
  let dirX = ((x - unit.x) / d) * Math.sign(step)
  let dirY = ((y - unit.y) / d) * Math.sign(step)
  const body = bodyOf(unit)
  let blocker: Rock | null = null
  let blockerAt = Infinity
  for (const rock of rocks) {
    const along = (rock.x - unit.x) * dirX + (rock.y - unit.y) * dirY
    if (along <= 0 || along > Math.min(step > 0 ? d : Infinity, ROCK_LOOK_AHEAD) + rock.r) continue
    const off = Math.abs((rock.x - unit.x) * dirY - (rock.y - unit.y) * dirX)
    if (off < rock.r + body && along < blockerAt) [blocker, blockerAt] = [rock, along]
  }
  if (blocker) {
    const toX = blocker.x - unit.x
    const toY = blocker.y - unit.y
    if (unit.avoid?.rock !== blocker.id) unit.avoid = { rock: blocker.id, side: toX * dirY - toY * dirX >= 0 ? 1 : -1 }
    const length = Math.hypot(toX, toY) || 1
    dirX = (unit.avoid.side * toY) / length
    dirY = (-unit.avoid.side * toX) / length
  } else unit.avoid = undefined
  unit.heading = Math.atan2(dirY, dirX)
  unit.x += dirX * move
  unit.y += dirY * move
}

/** Drifts and turns the rocks, each bouncing off the edges of the band it drifts in. */
function driftRocks(battle: TacticalBattle, dt: number): void {
  for (const rock of battle.rocks) {
    rock.x += rock.vx * dt
    rock.y += rock.vy * dt
    rock.angle += rock.spin * dt
    const [left, right] = [ARENA.width * ROCK_BAND.from + rock.r, ARENA.width * ROCK_BAND.to - rock.r]
    const [top, bottom] = [rock.r + 30, ARENA.height - rock.r - 30]
    if ((rock.x < left && rock.vx < 0) || (rock.x > right && rock.vx > 0)) rock.vx = -rock.vx
    if ((rock.y < top && rock.vy < 0) || (rock.y > bottom && rock.vy > 0)) rock.vy = -rock.vy
  }
}

/** Keeps a ship out of the rocks: pushed back to the edge of any it overlaps (a rock drifting into it shoves it aside). */
function keepOut(battle: TacticalBattle, unit: Unit): void {
  const body = bodyOf(unit)
  for (const rock of battle.rocks) {
    const d = dist(unit, rock)
    const min = rock.r + body
    if (d >= min) continue
    if (d < 1e-6) unit.x = rock.x + min
    else {
      unit.x = rock.x + ((unit.x - rock.x) / d) * min
      unit.y = rock.y + ((unit.y - rock.y) / d) * min
    }
  }
}

/**
 * Fires the beams of a unit's volley whose moment has come, from their guns on the hull, each with its share of the
 * shot (a target gone or out of reach by then: the beam is lost).
 */
function fireVolley(battle: TacticalBattle, unit: Unit, byId: ReadonlyMap<ShipId, Unit>): void {
  if (unit.volley.length === 0) return
  const due = unit.volley.filter((v) => v.at <= battle.time)
  unit.volley = unit.volley.filter((v) => v.at > battle.time)
  for (const { target: id, gun } of due) {
    const aim = byId.get(id)
    if (!aim || aim.hull <= 0 || dist(unit, aim) > unit.range * 1.1 || !lineClear(battle, unit, aim)) continue
    // A nebula's ambush at first; an asteroid field's cover for a target among the rocks.
    const ambush = battle.time < AMBUSH.seconds && battle.ambushers.includes(unit.id) ? AMBUSH.damage : 1
    const cover = inCover(battle, aim) ? ROCK_COVER : 1
    aim.hull -= (unit.damage / unit.guns) * damageAgainst(unit.type, aim.type) * ambush * cover
    const [mx, my] = unit.mounts[gun] ?? [0, 0]
    const cos = Math.cos(unit.heading)
    const sin = Math.sin(unit.heading)
    const x1 = unit.x + mx * cos - my * sin
    const y1 = unit.y + mx * sin + my * cos
    battle.shots.push({ size: SHIP_SIZE[unit.type], x1, y1, x2: aim.x, y2: aim.y, owner: unit.owner, age: 0, volley: gun })
    // Firing from the clouds gives it away, for a moment.
    if (battle.hidden.includes(unit.id)) battle.exposed[unit.id] = battle.time + REVEAL_SECONDS
  }
}

/** Advances the battle by `dt` seconds. */
export function updateBattle(battle: TacticalBattle, dt: number): void {
  if (battle.ended) return
  battle.time += dt
  driftRocks(battle, dt)
  const byId = new Map(battle.units.map((u) => [u.id, u]))

  for (const unit of battle.units) {
    const step = unit.speed * dt
    const order = unit.order
    // Who to shoot at: the ordered target, else the nearest enemy.
    let target: Unit | null = order?.kind === 'attack' ? (byId.get(order.target) ?? null) : null
    if (target && (!hostile(battle, unit, target) || !seen(battle, target))) target = null
    if (order?.kind === 'attack' && !target) unit.order = null
    target ??= nearestHostile(battle, unit)

    if (order?.kind === 'move') {
      steer(unit, order.x, order.y, step, battle.rocks)
      if (dist(unit, order) < 4) unit.order = { kind: 'hold', x: order.x, y: order.y }
    } else if (order?.kind === 'hold') {
      // Stays put and fires at whatever comes in range.
    } else if (!isArmed(unit)) {
      // Unarmed ships keep out of reach.
      const threat = nearestHostile(battle, unit, true)
      if (threat && dist(unit, threat) < FLEE_DISTANCE) steer(unit, threat.x, threat.y, -step, battle.rocks)
    } else if (target && (dist(unit, target) > unit.range * 0.85 || !lineClear(battle, unit, target))) {
      // Closer while out of range, or round the rock in the way.
      steer(unit, target.x, target.y, step, battle.rocks)
    } else if (target) {
      unit.heading = Math.atan2(target.y - unit.y, target.x - unit.x)
    } else if (!isStationary(unit.type) && battle.units.some((u) => hostile(battle, unit, u)) && Math.abs(unit.x - ARENA.width / 2) > 40) {
      // No enemy seen (they lie hidden in a nebula): on towards the middle.
      steer(unit, ARENA.width / 2, unit.y, step, battle.rocks)
    }

    // A volley: at the target if in range, else at anything in range; each further gun at the next-nearest enemy in
    // range it isn't shooting yet (or the first target again), the guns a moment apart.
    unit.cooldown -= dt
    if (isArmed(unit) && unit.cooldown <= 0) {
      const first = target && dist(unit, target) <= unit.range && lineClear(battle, unit, target) ? target : nearestInRange(battle, unit)
      if (first) {
        const others = battle.units
          .filter((u) => u !== first && hostile(battle, unit, u) && seen(battle, u) && dist(unit, u) <= unit.range && lineClear(battle, unit, u))
          .sort((a, b) => dist(unit, a) - dist(unit, b))
        for (let gun = 0; gun < unit.guns; gun++) {
          const aim = gun === 0 ? first : (others[gun - 1] ?? first)
          unit.volley.push({ target: aim.id, at: battle.time + gun * GUN_STAGGER, gun })
        }
        unit.cooldown = FIRE_INTERVAL
      }
    }
    fireVolley(battle, unit, byId)
  }

  // Keep ships apart and inside the battlefield (space bases never move: the others make way).
  for (const a of battle.units) {
    if (isStationary(a.type)) continue
    for (const b of battle.units) {
      if (a === b) continue
      const d = dist(a, b)
      const min = SPACING + (SHIP_SIZE[a.type] + SHIP_SIZE[b.type]) / 3
      if (d > 0 && d < min) {
        const push = ((min - d) / d) * 0.5 * (isStationary(b.type) ? 2 : 1)
        a.x += (a.x - b.x) * push * 0.5
        a.y += (a.y - b.y) * push * 0.5
      }
    }
    a.x = Math.max(20, Math.min(ARENA.width - 20, a.x))
    a.y = Math.max(20, Math.min(ARENA.height - 20, a.y))
    keepOut(battle, a)
  }
  // Ships lying in wait that left the nebula's clouds are seen, for good.
  if (battle.hidden.length > 0) battle.hidden = battle.hidden.filter((id) => byId.get(id) && battle.clouds.some((c) => dist(byId.get(id)!, c) < c.r))

  routDefenseless(battle)

  // Wrecks.
  for (const unit of battle.units) {
    if (unit.hull <= 0) {
      battle.blasts.push({ x: unit.x, y: unit.y, size: SHIP_SIZE[unit.type], age: 0 })
      battle.destroyed.push({ ...unit, hull: 0 })
    }
  }
  battle.units = battle.units.filter((u) => u.hull > 0)

  // Effects fade.
  for (const shot of battle.shots) shot.age += dt
  for (const blast of battle.blasts) blast.age += dt
  battle.shots = battle.shots.filter((s) => s.age < 0.25)
  battle.blasts = battle.blasts.filter((b) => b.age < 0.8)

  battle.ended = endOf(battle)
}

/** The nearest enemy it can see, in range, with no rock in the way. */
function nearestInRange(battle: TacticalBattle, unit: Unit): Unit | null {
  let best: Unit | null = null
  let bestDist = Infinity
  for (const other of battle.units) {
    if (!hostile(battle, unit, other) || !seen(battle, other)) continue
    const d = dist(unit, other)
    if (d <= unit.range && d < bestDist && lineClear(battle, unit, other)) [best, bestDist] = [other, d]
  }
  return best
}

/** Over when the player has no ships left, no enemy ships are left, or nobody can shoot. */
function endOf(battle: TacticalBattle): BattleEnd | null {
  const mine = battle.units.filter((u) => u.owner === battle.playerId)
  const theirs = battle.units.filter((u) => battle.wars.includes(pairKey(u.owner, battle.playerId)))
  if (mine.length === 0) return theirs.length === 0 ? 'draw' : 'defeat'
  if (theirs.length === 0) return 'victory'
  // Both sides still have ships: it goes on while anyone can shoot (an armed side hunts
  // down unarmed ships, and different enemy empires fight each other too).
  return battle.units.some(isArmed) ? null : 'draw'
}

/**
 * As in the simulated battles (routDefenseless in combat.ts): an empire left with only unarmed ships (transports, colony
 * ships, scouts) while an enemy still has armed ones has nothing to fight with, and loses them all at once. Otherwise such
 * ships could keep out of reach of ships that can't chase them (space bases), and the battle would never end.
 */
function routDefenseless(battle: TacticalBattle): void {
  const armed = battle.units.filter(isArmed)
  for (const unit of battle.units) {
    if (armed.some((a) => a.owner === unit.owner)) continue
    if (armed.some((a) => hostile(battle, a, unit))) unit.hull = 0
  }
}

/** Player orders for some of their ships: move to a point (spread around it), or attack a ship. */
export function orderMove(battle: TacticalBattle, ids: readonly ShipId[], x: number, y: number): void {
  const units = battle.units.filter((u) => ids.includes(u.id) && u.owner === battle.playerId)
  const side = Math.ceil(Math.sqrt(units.length))
  units.forEach((u, i) => {
    const dx = ((i % side) - (side - 1) / 2) * 34
    const dy = (Math.floor(i / side) - (side - 1) / 2) * 34
    u.order = { kind: 'move', x: Math.max(20, Math.min(ARENA.width - 20, x + dx)), y: Math.max(20, Math.min(ARENA.height - 20, y + dy)) }
  })
}

export function orderAttack(battle: TacticalBattle, ids: readonly ShipId[], target: ShipId): void {
  for (const u of battle.units) if (ids.includes(u.id) && u.owner === battle.playerId && isArmed(u)) u.order = { kind: 'attack', target }
}

/** Fights the rest of the battle out with every ship on its own (for "Auto-resolve"). */
export function autoResolve(battle: TacticalBattle, maxSeconds = 600): void {
  for (const u of battle.units) u.order = null
  while (!battle.ended && battle.time < maxSeconds) updateBattle(battle, 0.1)
  if (!battle.ended) battle.ended = 'draw'
}

/** The battle's result for the game: final hull of every ship that took part (0 = destroyed). */
export function battleResult(battle: TacticalBattle): Record<ShipId, number> {
  const hulls: Record<ShipId, number> = {}
  for (const u of battle.destroyed) hulls[u.id] = 0
  for (const u of battle.units) hulls[u.id] = Math.max(0, u.hull)
  return hulls
}

/** The unit under a battlefield point, if any. */
export function unitAt(battle: TacticalBattle, x: number, y: number): Unit | null {
  let best: Unit | null = null
  let bestDist = Infinity
  for (const u of battle.units) {
    if (u.owner !== battle.playerId && !seen(battle, u)) continue
    const d = dist(u, { x, y })
    if (d <= SHIP_SIZE[u.type] + 8 && d < bestDist) [best, bestDist] = [u, d]
  }
  return best
}
