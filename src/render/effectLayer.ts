// Effects over the galaxy map: a Canvas 2D layer above the Pixi canvas, following the camera.
// - Superweapon blasts: each new log entry of the player's for one going off starts its effect at
//   the entry's system (its sound comes from the same entry: audio/gameSounds.ts).
// - Lasers, for as long as a fight lasts: fleets trading fire in simulated battles (in systems and
//   on lanes), and fleets bombarding a planet with the Orbital Lances (combatFx.ts). Only fleets the
//   player sees, at their markers.
// Effects run in real time, paused or not, and the layer draws nothing (and costs nothing) while none plays.
import { SHIPS } from '../game/data/ships'
import { atWar } from '../game/diplomacy/relations'
import type { EmpireId, Fleet, FleetId, GameState, SystemId } from '../game/types'
import type { Camera } from './camera'
import { drawBattleBeams, drawLanceBombardment, type Point } from './combatFx'
import { drawFx, FX_DURATION, FX_OF_LOG, type FxKind } from './superweaponFx'

/** An effect's size on the map, in map units (a system's ring is 12). */
export const FX_RADIUS = 30

/** A bombarded planet's size for the lances' beams, in map units. */
export const LANCE_RADIUS = 12

/** Where the map draws fleets (map units, undefined when out of sight), and their markers' size on screen. */
export interface FleetMarkers {
  fleetPoint(id: FleetId): Point | undefined
  readonly fleetMarkerSize: number
}

const armed = (fleet: Fleet) => fleet.ships.some((ship) => SHIPS[ship.type].attack > 0)

/** A steady number from a fleet's id, so each fleet keeps its own pattern of shots. */
const seedOf = (id: string) => [...id].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0

interface Effect {
  kind: FxKind
  systemId: SystemId
  start: number
  seed: number
}

export class EffectLayer {
  private readonly canvas = document.createElement('canvas')
  private readonly ctx = this.canvas.getContext('2d')!
  private effects: Effect[] = []
  /** The newest log entry already looked at (older ones never start an effect, so a continued game doesn't replay them). */
  private seenLogId = Number.POSITIVE_INFINITY
  private drewLast = false

  constructor(host: HTMLElement) {
    this.canvas.className = 'pointer-events-none absolute inset-0 block'
    host.appendChild(this.canvas)
  }

  /** Called every frame: picks up new blasts, and draws them and the fights going on. */
  update(game: GameState | null, me: EmpireId | null, camera: Camera, markers: FleetMarkers, now: number, resolution: number): void {
    if (!game || !me) return
    this.collect(game, me, now)
    const fights = this.fights(game, markers)
    const { width, height } = camera
    if (this.effects.length === 0 && fights.length === 0) {
      if (this.drewLast) this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height)
      this.drewLast = false
      return
    }
    if (this.canvas.width !== Math.round(width * resolution) || this.canvas.height !== Math.round(height * resolution)) {
      this.canvas.width = Math.round(width * resolution)
      this.canvas.height = Math.round(height * resolution)
    }
    const ctx = this.ctx
    ctx.setTransform(resolution, 0, 0, resolution, 0, 0)
    ctx.clearRect(0, 0, width, height)
    const r = Math.max(8, FX_RADIUS * camera.zoom)
    this.effects = this.effects.filter((fx) => (now - fx.start) / 1000 <= FX_DURATION[fx.kind])
    for (const fx of this.effects) {
      const system = game.systems[fx.systemId]
      if (!system) continue
      const at = camera.worldToScreen(system.x, system.y)
      drawFx(ctx, fx.kind, (now - fx.start) / 1000, at.x, at.y, r, fx.seed)
    }
    const t = now / 1000
    for (const fight of fights) {
      const from = camera.worldToScreen(fight.from.x, fight.from.y)
      const to = camera.worldToScreen(fight.to.x, fight.to.y)
      if (fight.lances) drawLanceBombardment(ctx, from, to, Math.max(6, LANCE_RADIUS * camera.zoom), t, fight.seed)
      else drawBattleBeams(ctx, from, to, t, fight.color, fight.seed, markers.fleetMarkerSize * 0.6)
    }
    this.drewLast = true
  }

  /** Who is firing at whom right now, among the fleets the player sees. */
  private fights(game: GameState, markers: FleetMarkers): { from: Point; to: Point; color: number; seed: number; lances: boolean }[] {
    const out: { from: Point; to: Point; color: number; seed: number; lances: boolean }[] = []
    // Each armed fleet fires at one enemy among those fighting with it.
    const exchange = (fleets: Fleet[]) => {
      fleets.forEach((fleet, i) => {
        const from = markers.fleetPoint(fleet.id)
        if (!from || !armed(fleet)) return
        const enemies = fleets.filter((other) => atWar(game, fleet.owner, other.owner) && markers.fleetPoint(other.id))
        if (enemies.length === 0) return
        const target = enemies[i % enemies.length]
        out.push({ from, to: markers.fleetPoint(target.id)!, color: game.empires[fleet.owner].color, seed: seedOf(fleet.id), lances: false })
      })
    }
    for (const systemId of Object.keys(game.battles) as SystemId[]) {
      exchange(Object.values(game.fleets).filter((f) => f.systemId === systemId && f.path.length === 0))
    }
    for (const battle of game.laneBattles) exchange(battle.lane.fleetIds.map((id) => game.fleets[id]).filter(Boolean))
    // The Orbital Lances: a fleet bombarding a planet (while no enemy fleet is there to fight).
    for (const fleet of Object.values(game.fleets)) {
      const planet = fleet.bombarding ? game.planets[fleet.bombarding] : undefined
      const from = markers.fleetPoint(fleet.id)
      if (!planet?.colony || !from || fleet.path.length > 0 || planet.systemId !== fleet.systemId || game.battles[fleet.systemId]) continue
      const system = game.systems[planet.systemId]
      out.push({ from, to: { x: system.x, y: system.y }, color: game.empires[fleet.owner].color, seed: seedOf(fleet.id), lances: true })
    }
    return out
  }

  private collect(game: GameState, me: EmpireId, now: number): void {
    const newest = game.log.at(-1)?.id ?? -1
    if (this.seenLogId === Number.POSITIVE_INFINITY || newest < this.seenLogId) {
      // A new or continued game: start from its present.
      this.seenLogId = newest
      this.effects = []
      return
    }
    for (let i = game.log.length - 1; i >= 0 && game.log[i].id > this.seenLogId; i--) {
      const entry = game.log[i]
      const kind = FX_OF_LOG[entry.message.key]
      // An attacker's and a victim's entry for the same blast start it only once.
      if (!kind || entry.empireId !== me || !entry.systemId) continue
      if (this.effects.some((fx) => fx.kind === kind && fx.systemId === entry.systemId && now - fx.start < 500)) continue
      this.effects.push({ kind, systemId: entry.systemId, start: now, seed: entry.id * 7919 + entry.tick })
    }
    this.seenLogId = newest
  }

  destroy(): void {
    this.canvas.remove()
  }
}
