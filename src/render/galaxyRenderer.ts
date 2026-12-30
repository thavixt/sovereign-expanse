// Draws the galaxy map with PixiJS. `update` runs every frame with the current store state,
// redraws only the layers whose inputs changed (compared by reference) and says whether the
// frame needs rendering at all: nothing is drawn while nothing changes.
import { Application, Container, Graphics, Rectangle, Sprite, Texture, TilingSprite } from 'pixi.js'
import { depthOf } from './view'
import { STAR_COLORS } from '../game/data/galaxy'
import { fleetSpeed, freeFlightShortcuts, hopLength, medianLaneLength } from '../game/fleets/movement'
import { SHIPS } from '../game/data/ships'
import { isBesieged } from '../game/state'
import { atWar } from '../game/diplomacy/relations'
import { TICKS_PER_DAY } from '../game/data/time'
import { Rng, seedFromString } from '../game/rng'
import type { Empire, EmpireId, Fleet, FleetId, GameState, Planet, PlanetId, StarSystem, SystemId } from '../game/types'
import { siteOwner, siteShare } from '../game/megaprojects/sites'
import { knowledgeOf, type SystemKnowledge } from '../game/galaxy/visibility'
import type { GameStore } from '../store/gameStore'
import { tickFraction } from '../loop'
import { selectedIds } from '../store/selection'
import { Camera, DEFAULT_ZOOM, MAX_ZOOM, MIN_ZOOM } from './camera'
import type { ScreenBox } from './input'
import { LANE_BATTLE_SIDE } from './combatFx'
import { mapColor, type MapMode } from './relationColors'
import { SensorFog } from './sensorFog'
import { laneStubs, parkedSystems, type LaneStub } from './frontier'
import { drawPlanet, PLANET_TEXTURE_SIZE } from './planetSprites'
import { freighterPositions, shipyardsAtWork, trafficRoutes, type TrafficRoute } from './traffic'
import { systemName } from '../i18n/message'
import { isBase } from '../game/fleets/bases'
import { drawShip } from '../tactical/shipShapes'
import { compositionKey, fleetComposition, fleetIconCanvas, fleetIconLayout, type FleetPart } from './fleetIcon'

const LANE_COLOR = 0x64748b
/** The tips of lanes into uncharted space: right-click one to send a fleet to the system it leads to. */
const STUB_TIP_COLOR = 0xa5b4c8
/** The tips of lanes into uncharted space: right-click one to send a fleet to the system it leads to. */
const SELECTION_COLOR = 0x7dd3fc
/** The post of the selected fleet attacking an area (Defend area's and patrols' are PATROL_COLOR). */
const ATTACK_COLOR = 0xf87171
/** Free flight: the dotted lines to the systems the selected fleet could fly straight to. */
const JUMP_COLOR = 0x7dd3fc
const BATTLE_COLOR = 0xf87171
/** Nebulae: a violet haze, this wide in median lanes; asteroid fields: a ring of rocks round the star. */
const NEBULA_COLOR = 0xa855f7
const NEBULA_RADIUS = 0.6
const ASTEROID_COLOR = 0xa8a29e
/** Names of colonies held by empires the player is at peace with: faded, like their fleets. */
const NEUTRAL_NAME_ALPHA = 0.45
/** A siege the player is part of: its own colony besieged (red), or a colony it besieges (amber). */
const SIEGED_COLOR = 0xf87171
const SIEGING_COLOR = 0xfbbf24
/** An armed enemy fleet on its way to one of the player's colonies: its route in this colour. */
const THREAT_COLOR = 0xef4444
/** Rings marking the ends of a patrol (being picked, or of the selected fleet). */
const PATROL_COLOR = 0xfbbf24
const LABEL_VISIBLE = 0xe2e8f0
const LABEL_EXPLORED = 0x94a3b8
/** A system's planet circles its star at this distance; its radius by size (map units at zoom 1, scaled like the stars). */
const PLANET_ORBIT = 23
/** How far below its star a system's name sits (map units at zoom 1, scaled like the stars): clear of the orbit and its planet. */
const LABEL_OFFSET = PLANET_ORBIT + 8
const PLANET_RADIUS = { small: 4.5, medium: 5.5, large: 7 } as const
/** Space bases: how far outside its planet they circle, their half-size (map units, scaled like the stars), how fast they go round (radians per game-time second), and their picture's size (px). */
const BASE_ORBIT_GAP = 5.5
const BASE_SIZE = 4
const BASE_ORBIT_SPEED = 0.5
const BASE_TEXTURE_SIZE = 64
const NEUTRAL_BASE_TINT = 0x777777
/** Orbital speeds (radians per second of game time at 1×), each system's somewhere in between, all anticlockwise. */
const ORBIT_SPEED = { min: 0.05, max: 0.14 } as const
const ORBIT_COLOR = 0x94a3b8
/** The sphere's share of its picture (planetSprites.ts leaves a margin for the atmosphere). */
const PLANET_FILL = 0.4
/** Freighters between the player's colonies, and to trade partners; the craft circling a shipyard at work. */
const FREIGHTER_COLOR = 0xe2e8f0
const TRADE_FREIGHTER_COLOR = 0xfcd34d
/** Traffic moves for this long (ms) after the last tick: while time runs (online too, where the session steps it). */
const TRAFFIC_RUNNING_MS = 400
/** The hologram grid (drawGrid): map units between its lines, how far past the galaxy it reaches, its colour and opacity. */
const GRID_STEP = 120
const GRID_MARGIN = 600
const GRID_COLOR = 0x38bdf8
const GRID_ALPHA = 0.07
/** The grid fades out beyond the galaxy in this many steps of opacity. */
const GRID_FADE_STEPS = 6
/** Clicks within this many screen px of a star select it. */
const HIT_RADIUS = 20
/** Hit areas grow by this much for taps: a finger is less precise than a mouse. */
const TOUCH_HIT_SCALE = 1.5
/** Fleet marker size (map units at zoom 1; scaled like the stars). Spacing, offset and click area follow it. */
const FLEET_SIZE = 15
/** Opacity of the markers of fleets whose empire is not at war with the player. */
const NEUTRAL_FLEET_ALPHA = 0.4
/** Clicks within this many screen px of a fleet marker select it (fleets win over stars); a big fleet's icon reaches further. */
const FLEET_HIT_RADIUS = FLEET_SIZE * 1.4
/** Map units per icon unit of a fleet's icon (fleetIcon.ts) at zoom 1, scaled like the stars; and pixels per icon unit in its picture (sharp when zoomed in). */
const FLEET_ICON_SCALE = 1.6
const FLEET_ICON_TEXTURE_SCALE = 4
/** Fleet icon pictures kept (by composition, colour and species) before the cache is emptied of those not shown. */
const FLEET_ICON_CACHE = 200
/** Space between docked fleets in their row above the star (map units at zoom 1). */
const DOCKED_GAP = 10
/** Zoom when a game starts, centred on the homeworld. */
/**
 * While zooming, lanes scale with the map instead of being rebuilt every frame: they are
 * redrawn at the right width once the zoom has held still this long (ms), or at once when it
 * has changed by more than LANE_REDRAW_ZOOM since they were drawn.
 */
const LANE_SETTLE_MS = 150
const LANE_REDRAW_ZOOM = 1.25
/** With only pulsing rings animating, the map is drawn at most this often (ms): about 20 fps. */
const ANIMATION_FRAME_MS = 50
/** Keyboard panning speed, in screen px per second (the same at every zoom). */
const KEY_PAN_SPEED = 700

export type PanDirection = 'up' | 'down' | 'left' | 'right'

/** A fleet's icon to stand upright (billboards.ts): picture, point and heading on the map canvas, canvas px per picture px, opacity. */
export interface FleetBillboard {
  image: HTMLCanvasElement
  x: number
  y: number
  angle: number
  pixel: number
  alpha: number
}
export type ViewDirection = 'tiltMore' | 'tiltLess' | 'turnLeft' | 'turnRight'

/** A vector turned by `angle` radians (clockwise on screen, where y points down). */
const turn = (x: number, y: number, angle: number) => ({ x: x * Math.cos(angle) - y * Math.sin(angle), y: x * Math.sin(angle) + y * Math.cos(angle) })

interface SystemView {
  container: Container
  body: Graphics
  /** Its name, drawn upright above the tilted map by the billboard layer (billboards.ts): text, colour, shown. */
  name: { text: string; color: number; shown: boolean; alpha: number }
  /** Its planet, a shaded sphere beside the star (charted systems only). */
  planet: Sprite
  /** What the body, planet and name were last drawn for. */
  drawn: { knowledge: SystemKnowledge; owner: number | null; ring: string; planet: string; peaceful: boolean } | null
}

/** Owner of each system (its label colour): the empire of its first colony. */
function systemOwners(planets: Record<PlanetId, Planet>): Map<SystemId, EmpireId> {
  const owners = new Map<SystemId, EmpireId>()
  for (const p of Object.values(planets)) if (p.colony && !owners.has(p.systemId)) owners.set(p.systemId, p.colony.owner)
  return owners
}

export class GalaxyRenderer {
  readonly camera = new Camera()
  private readonly app: Application
  private readonly starfield: TilingSprite
  private readonly world = new Container()
  /** Sensor coverage: a glow where the player sees, a darker sky where nothing is charted. */
  private readonly fog = new SensorFog()
  private readonly lanes = new Graphics()
  /** Nebulae and asteroid fields of charted systems, under the lanes. */
  private readonly terrainLayer = new Graphics()
  /** A faint grid on the galaxy's plane, the hologram it is seen as (docs/CAMERA.md stage 3): its lines converge with the tilt. */
  private readonly grid = new Graphics()
  private readonly systemLayer = new Container()
  private readonly selection = new Graphics()
  private readonly fleetPaths = new Graphics()
  private readonly fleetLayer = new Graphics()
  /** Fleet icons (fleetIcon.ts): one sprite per fleet shown, under the selection rings drawn in fleetLayer. */
  /** Fleet icon pictures, by composition, colour and species (fleetIcon.ts); drawn upright by the billboard layer. */
  private readonly fleetIconImages = new Map<string, HTMLCanvasElement>()
  /**
   * The fleet icons to draw this frame, for the billboard layer (billboards.ts): picture, point and heading on the map
   * canvas, how many canvas px a picture px covers, and whether faded. Bumped `fleetsVersion` when redrawn.
   */
  fleetBillboards: FleetBillboard[] = []
  fleetsVersion = 0
  /** Freighters and shipyard craft (traffic.ts), over the lanes and under the fleets. */
  private readonly trafficLayer = new Graphics()
  private readonly baseTextures = new Map<string, Texture>()
  /** Planet pictures, by type and ruin. */
  private readonly planetTextures = new Map<string, Texture>()
  /** The traffic routes, and what they were worked out from. */
  private routes: TrafficRoute[] = []
  private routesFor: unknown[] = []
  /** Seconds of traffic movement (it advances only while time runs), and when the game last ticked. */
  private trafficTime = 0
  private lastTick = -1
  private sinceTick = Infinity
  /** Screen positions of the fleets drawn last frame, for hit testing. */
  private fleetMarkers: { id: FleetId; x: number; y: number; r: number }[] = []
  /** Where each fleet drawn was last drawn, in map units (for the effect layer's lasers). */
  private fleetPoints = new Map<FleetId, { x: number; y: number }>()
  private views = new Map<SystemId, SystemView>()
  /** Lanes into uncharted space from where the player has a fleet stopped (see frontier.ts), as last drawn. */
  private stubs: LaneStub[] = []
  /** The fleets the parked systems were found from, and those systems (with a key: their sorted ids). */
  private fleetsRef: GameState['fleets'] | null = null
  private parked = new Set<SystemId>()
  private parkedKey = ''
  private time = 0
  hoveredSystemId: SystemId | null = null
  /** Camera directions held down on the keyboard (see input.ts), e.g. "up". */
  readonly heldPan = new Set<PanDirection>()
  /** View keys held down (input.ts): tilt more or less, turn left or right. */
  readonly heldView = new Set<ViewDirection>()
  /**
   * How far the map is turned on screen (radians, clockwise; render/view.ts turns the canvas with CSS). Names and docked
   * fleets are turned back by it, so they stay upright, and WASD pans along the screen.
   */
  viewRotation = 0
  /** The zoom a new galaxy (a new or loaded game) starts at: the one last used (settings.cameraZoom). */
  startZoom = DEFAULT_ZOOM
  /**
   * Where a point of the map canvas appears on screen, and its depth scale (render/view.ts: projectToScreen, set by
   * GalaxyCanvas for the current view; flat by default). Picking measures on screen with it, so a star or fleet is as
   * easy to hit as it looks, near or far.
   */
  toScreen: (x: number, y: number) => { x: number; y: number; scale: number } = (x, y) => ({ x, y, scale: 1 })
  /** Bumped whenever a system's name, colour or visibility changes (the billboard layer redraws then). */
  namesVersion = 0
  /** The rotation names and docked fleets were last laid out for. */
  private laidOutRotation = 0

  // Inputs of the last redraw, compared by reference.
  private systems: Record<SystemId, StarSystem> | null = null
  private planets: Record<PlanetId, Planet> | null = null
  /** The empire this device commands (the store's `me`), set each frame: what the map is drawn for. */
  private me = '' as EmpireId
  private player: Empire | null = null
  private knowledgeRef: Empire['knowledge'] | null = null
  /** The relations the names were last faded for (a war declared or peace made fades them again). */
  private relationsRef: GameState['relations'] | null = null
  /** Armed enemy fleets on their way to the player's colonies: each target system and the days until the first arrives. */
  threats: { id: SystemId; days: number }[] = []
  private threatsKey = ''
  /** Sieges the player is part of, worked out once per game state. */
  private sieges: { game: GameState | null; marks: { systemId: SystemId; color: number }[] } = { game: null, marks: [] }
  private reveal = false
  private zoom = 0
  private owners = new Map<SystemId, EmpireId>()
  private focusNonce = -1
  /** What the last drawn frame showed, to tell whether anything changed since. */
  private drawn = {
    x: NaN,
    y: NaN,
    zoom: NaN,
    width: 0,
    height: 0,
    game: null as GameState | null,
    selectedSystemId: null as SystemId | null,
    selectedFleetId: null as FleetId | null,
    fleetGroup: null as GameStore['fleetGroup'] | null,
    hoveredSystemId: null as SystemId | null,
    revealMap: false,
    patrolPick: null as GameStore['patrolPick'],
    mapMode: 'owners' as MapMode,
  }
  /** How empires are coloured: by owner, or by relation to the player (render/relationColors.ts). */
  private mapMode: MapMode = 'owners'
  /** Time since the last drawn frame (ms). */
  private sinceDrawn = Infinity
  /** The zoom the lanes were last drawn for, and how long the zoom has held still (ms). */
  private lanesZoom = 0
  private zoomStill = 0

  constructor(app: Application) {
    this.app = app
    this.starfield = new TilingSprite({ texture: this.makeStarfieldTexture(), width: 1, height: 1 })
    app.stage.addChild(this.starfield, this.fog.sprite, this.world)
    this.world.addChild(this.grid, this.terrainLayer, this.lanes, this.trafficLayer, this.fleetPaths, this.selection, this.systemLayer, this.fleetLayer)
  }

  /** Called every frame. Returns true if the frame changed and must be rendered. */
  update(store: GameStore, deltaMs: number): boolean {
    this.time += deltaMs
    this.sinceDrawn += deltaMs
    const cam = this.camera
    cam.width = this.app.screen.width
    cam.height = this.app.screen.height
    const game = store.game
    if (!game || !store.me) return false
    this.me = store.me

    if (game.systems !== this.systems) this.rebuild(game)
    if (store.focusRequest && store.focusRequest.nonce !== this.focusNonce) {
      this.focusNonce = store.focusRequest.nonce
      const s = game.systems[store.focusRequest.systemId]
      if (s) cam.target = { x: s.x, y: s.y }
    }
    cam.glide(deltaMs)
    this.panWithKeys(deltaMs)

    this.world.scale.set(cam.zoom)
    this.world.position.set(cam.width / 2 - cam.x * cam.zoom, cam.height / 2 - cam.y * cam.zoom)
    this.starfield.width = cam.width
    this.starfield.height = cam.height
    this.starfield.tilePosition.set(-cam.x * cam.zoom * 0.15, -cam.y * cam.zoom * 0.15)

    const player = game.empires[this.me]
    const zoomChanged = cam.zoom !== this.zoom
    const rotationChanged = this.viewRotation !== this.laidOutRotation
    this.zoomStill = zoomChanged ? 0 : this.zoomStill + deltaMs
    const knowledgeChanged = player.knowledge !== this.knowledgeRef || store.revealMap !== this.reveal || game.planets !== this.planets
    if (game.planets !== this.planets) this.owners = systemOwners(game.planets)
    this.player = player
    const relationsChanged = game.relations !== this.relationsRef || store.mapMode !== this.mapMode
    this.mapMode = store.mapMode
    if (knowledgeChanged || zoomChanged || rotationChanged || relationsChanged) {
      this.relationsRef = game.relations
      this.knowledgeRef = player.knowledge
      this.reveal = store.revealMap
      this.planets = game.planets
      this.zoom = cam.zoom
      this.laidOutRotation = this.viewRotation
      this.drawSystems(game, zoomChanged || rotationChanged)
    }
    // Lanes: at once for new knowledge; while zooming only after a big step or once it settles.
    const zoomStep = Math.max(cam.zoom / this.lanesZoom, this.lanesZoom / cam.zoom)
    const lanesStale = this.lanesZoom !== cam.zoom && (zoomStep > LANE_REDRAW_ZOOM || this.zoomStill >= LANE_SETTLE_MS)
    // Lanes into uncharted space are drawn only from systems where the player has a fleet stopped.
    let parkedChanged = false
    if (game.fleets !== this.fleetsRef) {
      this.fleetsRef = game.fleets
      const parked = parkedSystems(game, this.me)
      const key = [...parked].sort().join(',')
      if (key !== this.parkedKey) [this.parked, this.parkedKey, parkedChanged] = [parked, key, true]
    }
    const lanesRedrawn = knowledgeChanged || lanesStale || parkedChanged
    if (lanesRedrawn) {
      this.lanesZoom = cam.zoom
      this.drawLanes(game)
    }
    const fogRedrawn = this.fog.update(game, this.me, (id) => this.knowledge(id), player.knowledge, this.reveal, cam)

    // Traffic moves while time runs: the game ticked lately (online too, where the store's speed stays 0).
    if (game.tick !== this.lastTick) [this.lastTick, this.sinceTick] = [game.tick, 0]
    else this.sinceTick += deltaMs
    const running = this.sinceTick < TRAFFIC_RUNNING_MS && !game.outcome
    if (running) this.trafficTime += (deltaMs / 1000) * Math.max(1, store.speed)
    const trafficChanged = this.updateRoutes(game, player)

    // Anything new since the last drawn frame? Moving fleets glide between ticks, so while time
    // runs they need every frame (and so does traffic); pulsing rings alone get a lower frame rate.
    const d = this.drawn
    const changed =
      lanesRedrawn ||
      fogRedrawn ||
      rotationChanged ||
      trafficChanged ||
      d.x !== cam.x ||
      d.y !== cam.y ||
      d.zoom !== cam.zoom ||
      d.width !== cam.width ||
      d.height !== cam.height ||
      d.game !== game ||
      d.selectedSystemId !== store.selectedSystemId ||
      d.selectedFleetId !== store.selectedFleetId ||
      d.fleetGroup !== store.fleetGroup ||
      d.hoveredSystemId !== this.hoveredSystemId ||
      d.revealMap !== store.revealMap ||
      d.mapMode !== store.mapMode ||
      d.patrolPick !== store.patrolPick
    // While time runs, planets circle their stars and traffic moves: every frame.
    const gliding = (store.speed > 0 && Object.values(game.fleets).some((f) => f.path.length > 0)) || running
    const pulsing =
      store.selectedSystemId !== null ||
      store.selectedFleetId !== null ||
      Object.keys(game.battles).length > 0 ||
      game.laneBattles.length > 0 ||
      game.megaprojects.some((m) => m.finishedAt === null) ||
      this.siegeMarks(game).length > 0
    if (!changed && !gliding && !(pulsing && this.sinceDrawn >= ANIMATION_FRAME_MS)) return false

    this.drawn = {
      x: cam.x,
      y: cam.y,
      zoom: cam.zoom,
      width: cam.width,
      height: cam.height,
      game,
      selectedSystemId: store.selectedSystemId,
      selectedFleetId: store.selectedFleetId,
      fleetGroup: store.fleetGroup,
      hoveredSystemId: this.hoveredSystemId,
      revealMap: store.revealMap,
      patrolPick: store.patrolPick,
      mapMode: store.mapMode,
    }
    this.sinceDrawn = 0
    this.drawSelection(game, store.selectedSystemId)
    this.drawPatrol(game, store.selectedFleetId, store.patrolPick)
    this.drawFleets(game, new Set(selectedIds(store)), store.speed > 0 ? tickFraction() : 0)
    this.orbitPlanets()
    this.drawTraffic(game)
    return true
  }

  /** Where a system's planet is on its orbit now (radians), from a starting angle and speed of its own. */
  private planetAngle(systemId: SystemId): number {
    let hash = 2166136261
    for (let i = 0; i < systemId.length; i++) hash = Math.imul(hash ^ systemId.charCodeAt(i), 16777619)
    const phase = ((hash >>> 0) % 3600) / 3600
    const speed = ORBIT_SPEED.min + (((hash >>> 12) % 1000) / 1000) * (ORBIT_SPEED.max - ORBIT_SPEED.min)
    // Anticlockwise on screen (y points down).
    return phase * Math.PI * 2 - this.trafficTime * speed
  }

  /** A system's planet's position relative to its star (map units). */
  private planetOffset(systemId: SystemId, scale: number): { x: number; y: number } {
    const angle = this.planetAngle(systemId)
    return { x: Math.cos(angle) * PLANET_ORBIT * scale, y: Math.sin(angle) * PLANET_ORBIT * scale }
  }

  /** Moves every shown planet along its orbit. */
  private orbitPlanets(): void {
    const scale = this.bodyScale
    for (const [systemId, view] of this.views) {
      if (!view.planet.visible) continue
      const p = this.planetOffset(systemId, scale)
      view.planet.position.set(p.x, p.y)
    }
  }

  /** Works the traffic routes out again if what they depend on changed; says whether it did. */
  private updateRoutes(game: GameState, player: Empire): boolean {
    const inputs = [game.planets, game.relations, player.knowledge, this.reveal]
    if (inputs.every((value, i) => value === this.routesFor[i])) return false
    this.routesFor = inputs
    this.routes = trafficRoutes(game, this.me, (id) => this.knowledge(id))
    return true
  }

  /** Freighters along the routes, and a craft circling each planet whose shipyard is building. */
  private drawTraffic(game: GameState): void {
    const g = this.trafficLayer.clear()
    const scale = this.bodyScale
    const size = 3.2 * scale
    for (const route of this.routes) {
      const color = route.kind === 'trade' ? TRADE_FREIGHTER_COLOR : FREIGHTER_COLOR
      for (const p of freighterPositions(route, this.trafficTime)) g.poly([p.x, p.y - size / 2, p.x + size / 2, p.y, p.x, p.y + size / 2, p.x - size / 2, p.y]).fill({ color, alpha: 0.9 })
    }
    for (const planetId of shipyardsAtWork(game, this.me)) {
      const planet = game.planets[planetId]
      const s = game.systems[planet.systemId]
      const at = this.planetOffset(planet.systemId, scale)
      const [cx, cy] = [s.x + at.x, s.y + at.y]
      const orbit = (PLANET_RADIUS[planet.size] + 3) * scale
      const angle = this.trafficTime * 1.6
      g.circle(cx + Math.cos(angle) * orbit, cy + Math.sin(angle) * orbit * 0.6, 1.6 * scale).fill({ color: FREIGHTER_COLOR, alpha: 0.95 })
    }
  }

  /** A planet's picture (drawn once per type and ruin). */
  private planetTexture(type: Planet['type'], ruin: Planet['ruin']): Texture {
    const key = `${type}:${ruin ?? ''}`
    let texture = this.planetTextures.get(key)
    if (!texture) {
      texture = Texture.from(drawPlanet(type, ruin))
      this.planetTextures.set(key, texture)
    }
    return texture
  }

  /** Puts a system's planet on its orbit, sized by the planet's size and scaled like the stars. */
  private placePlanet(view: SystemView, planet: Planet | undefined, scale: number): void {
    if (!planet) return
    const p = this.planetOffset(planet.systemId, scale)
    view.planet.position.set(p.x, p.y)
    // The sphere's radius in the picture is PLANET_FILL of its side.
    view.planet.scale.set((PLANET_RADIUS[planet.size] * scale) / (PLANET_FILL * PLANET_TEXTURE_SIZE))
  }

  /** The next update draws the frame whatever changed (e.g. after the canvas was resized). */
  invalidate(): void {
    this.drawn = { ...this.drawn, game: null }
  }

  /** Moves the camera while direction keys are held (W = up, so the view scrolls up). */
  private panWithKeys(deltaMs: number): void {
    if (this.heldPan.size === 0) return
    const has = (d: PanDirection) => (this.heldPan.has(d) ? 1 : 0)
    const dx = has('right') - has('left')
    const dy = has('down') - has('up')
    if (dx === 0 && dy === 0) return
    // Same speed diagonally as straight.
    const step = (KEY_PAN_SPEED * Math.min(deltaMs, 100)) / 1000 / Math.hypot(dx, dy)
    // Along the screen, whatever the map's rotation: the direction turned back into the map's own.
    const back = turn(dx, dy, -this.viewRotation)
    // panBy takes a drag delta: dragging the map left moves the view right.
    this.camera.panBy(-back.x * step, -back.y * step)
  }

  /**
   * The system under a screen point, if any: charted systems only (uncharted ones are hidden). With `orders`
   * (sending fleets), also the tip of a lane into uncharted space (shown beside a parked fleet), for the system it leads to.
   */
  systemAt(sx: number, sy: number, touch = false, orders = false): SystemId | null {
    if (!this.systems) return null
    let best: SystemId | null = null
    let bestDist = Infinity
    const reach = HIT_RADIUS * (touch ? TOUCH_HIT_SCALE : 1)
    const pointer = this.toScreen(sx, sy)
    // On screen, each within its reach scaled as it is drawn (a little smaller far away).
    const consider = (id: SystemId, x: number, y: number) => {
      const p = this.camera.worldToScreen(x, y)
      const q = this.toScreen(p.x, p.y)
      const d = Math.hypot(q.x - pointer.x, q.y - pointer.y)
      if (d < reach * depthOf(q.scale) && d < bestDist) [best, bestDist] = [id, d]
    }
    for (const s of Object.values(this.systems)) if (this.knowledge(s.id) !== 'unknown') consider(s.id, s.x, s.y)
    if (orders) for (const stub of this.stubs) consider(stub.systemId, stub.x, stub.y)
    return best
  }

  /** The fleet marker under a screen point, if any. */
  fleetAt(sx: number, sy: number, touch = false): FleetId | null {
    let best: FleetId | null = null
    // The nearest marker whose reach (its icon's, at least FLEET_HIT_RADIUS) covers the point.
    let bestDist = Infinity
    const pointer = this.toScreen(sx, sy)
    for (const m of this.fleetMarkers) {
      // On screen, as the billboard layer draws the icon there (depth-scaled).
      const q = this.toScreen(m.x, m.y)
      const d = Math.hypot(q.x - pointer.x, q.y - pointer.y)
      if (d < m.r * depthOf(q.scale) * (touch ? TOUCH_HIT_SCALE : 1) && d < bestDist) [best, bestDist] = [m.id, d]
    }
    return best
  }

  /** The fleets whose markers are in a box on the screen (where the view shows them). */
  fleetsIn({ left, top, width, height }: ScreenBox): FleetId[] {
    return this.fleetMarkers
      .filter((m) => {
        const q = this.toScreen(m.x, m.y)
        return q.x >= left && q.x <= left + width && q.y >= top && q.y <= top + height
      })
      .map((m) => m.id)
  }

  /** Fleets the player can see: their own, and others in or next to a visible system. */
  private fleetVisible(fleet: Fleet): boolean {
    if (fleet.owner === this.me) return true
    if (this.knowledge(fleet.systemId) === 'visible') return true
    return fleet.path.length > 0 && this.knowledge(fleet.path[0]) === 'visible'
  }

  /**
   * Fleet markers (each a formation of its ships, fleetIcon.ts) and the routes of the player's moving
   * fleets. Redrawn every frame: fleets move, and positions are interpolated between ticks.
   */
  private drawFleets(game: GameState, selected: ReadonlySet<FleetId>, fraction: number): void {
    const paths = this.fleetPaths.clear()
    const g = this.fleetLayer.clear()
    const scale = this.bodyScale
    const zoom = this.camera.zoom
    const markers: { id: FleetId; x: number; y: number; r: number }[] = []
    const points = new Map<FleetId, { x: number; y: number }>()
    // Space bases aren't in the row of fleets: they circle their planet (drawBases).
    const fleets = Object.values(game.fleets).filter((f) => this.fleetVisible(f) && !isBase(f))
    // Fleets fighting on a lane stand still (no interpolation).
    const engaged = new Set(game.laneBattles.flatMap((b) => b.lane.fleetIds))
    // Each fleet's icon (fleetIcon.ts): its ships, and its extent on the map.
    const iconScale = scale * FLEET_ICON_SCALE
    const icons = new Map(fleets.map((f) => {
      const parts = fleetComposition(f.ships)
      const { length, width } = fleetIconLayout(parts)
      return [f.id, { parts, length: length * iconScale, width: width * iconScale }]
    }))
    // Docked fleets sit in a row above their star (pointing up, so each takes its icon's width), the row as high as its tallest.
    const dockedRow = new Map<SystemId, { width: number; height: number; placed: number }>()
    for (const f of fleets) {
      if (f.path.length > 0) continue
      const row = dockedRow.get(f.systemId) ?? { width: -DOCKED_GAP * scale, height: 0, placed: 0 }
      const icon = icons.get(f.id)!
      dockedRow.set(f.systemId, { width: row.width + icon.width + DOCKED_GAP * scale, height: Math.max(row.height, icon.length), placed: 0 })
    }
    // Fleets fighting each other face off: each side drawn back from a meeting point and a little to
    // one side of the line (more of a side's fleets further out), facing it, so the sides face each
    // other at a slight angle, and the markers and the lasers between them (effectLayer.ts) show.
    // On a lane the meeting point is where they met (otherwise they'd sit on top of each other); in a
    // system, above the star, where the row of docked fleets would be.
    const battleSpots = new Map<FleetId, { x: number; y: number; angle: number }>()
    const faceOff = (mx: number, my: number, along: number, ids: readonly FleetId[]) => {
      const owners = [...new Set(ids.map((id) => game.fleets[id]?.owner).filter(Boolean))]
      const placed = new Map<string, number>()
      for (const id of ids) {
        const fleet = game.fleets[id]
        if (!fleet) continue
        const side = owners.indexOf(fleet.owner) % 2 === 0 ? 1 : -1
        const k = placed.get(fleet.owner) ?? 0
        placed.set(fleet.owner, k + 1)
        const out = (1 + k * 0.9) * FLEET_SIZE * scale
        const x = mx + side * (Math.cos(along) * out * 1.6 + Math.cos(along + Math.PI / 2) * out * LANE_BATTLE_SIDE)
        const y = my + side * (Math.sin(along) * out * 1.6 + Math.sin(along + Math.PI / 2) * out * LANE_BATTLE_SIDE)
        battleSpots.set(id, { x, y, angle: Math.atan2(my - y, mx - x) })
      }
    }
    for (const battle of game.laneBattles) {
      const [a, b] = battle.lane.systems.map((id) => game.systems[id])
      faceOff(a.x + (b.x - a.x) * battle.lane.at, a.y + (b.y - a.y) * battle.lane.at, Math.atan2(b.y - a.y, b.x - a.x), battle.lane.fleetIds)
    }
    for (const systemId of Object.keys(game.battles) as SystemId[]) {
      const system = game.systems[systemId]
      const docked = fleets.filter((f) => f.systemId === systemId && f.path.length === 0).map((f) => f.id)
      // With one empire's fleets alone there (fighting a planet), the row stays as it is.
      const above = turn(0, -(17 + FLEET_SIZE * 1.4) * scale, -this.viewRotation)
      if (new Set(docked.map((id) => game.fleets[id].owner)).size > 1) faceOff(system.x + above.x, system.y + above.y, -this.viewRotation, docked)
    }

    const billboards: FleetBillboard[] = []
    // Armed enemy fleets heading for the player's colonies: their route there in red, and how soon the first arrives.
    const myColonies = new Set<SystemId>()
    for (const [id, owner] of this.owners) if (owner === this.me) myColonies.add(id)
    const threats = new Map<SystemId, number>()
    for (const fleet of fleets) {
      const from = game.systems[fleet.systemId]
      let x: number
      let y: number
      let angle = -Math.PI / 2 // docked: pointing up
      const icon = icons.get(fleet.id)!
      const owner = game.empires[fleet.owner]
      // Its owner's colour, or in the diplomacy view its relation's.
      const color = mapColor(game, this.me, fleet.owner, this.mapMode)
      if (fleet.path.length === 0) {
        // Docked fleets sit in a row above their star, side by side.
        const row = dockedRow.get(fleet.systemId)!
        // Above the star and pointing up on screen, whatever the rotation.
        const at = turn(-row.width / 2 + row.placed + icon.width / 2, -19 * scale - row.height / 2, -this.viewRotation)
        row.placed += icon.width + DOCKED_GAP * scale
        x = from.x + at.x
        y = from.y + at.y
        angle = -Math.PI / 2 - this.viewRotation
        // In a battle: facing the enemy instead.
        const spot = battleSpots.get(fleet.id)
        if (spot) ({ x, y, angle } = spot)
      } else {
        const to = game.systems[fleet.path[0]]
        // (A hop of free flight takes longer than a lane: hopLength.)
        const ahead = engaged.has(fleet.id) ? 0 : (fraction * fleetSpeed(fleet, game.empires[fleet.owner])) / TICKS_PER_DAY / hopLength(game.systems, fleet.systemId, fleet.path[0])
        const t = Math.min(1, fleet.progress + ahead)
        x = from.x + (to.x - from.x) * t
        y = from.y + (to.y - from.y) * t
        angle = Math.atan2(to.y - from.y, to.x - from.x)
        const spot = battleSpots.get(fleet.id)
        if (spot) {
          x = spot.x
          y = spot.y
          angle = spot.angle
        }
        if (fleet.owner === this.me) {
          // The route ahead: dashes along each remaining lane; a leg of free flight (no lane) in longer, brighter dashes.
          let [px, py] = [x, y]
          let at = fleet.systemId
          for (const id of fleet.path) {
            const s = game.systems[id]
            const alpha = selected.has(fleet.id) ? 0.85 : 0.35
            if (game.systems[at].neighbours.includes(id)) this.dashedLine(paths, px, py, s.x, s.y, alpha, color)
            else this.dashedLine(paths, px, py, s.x, s.y, Math.min(1, alpha + 0.15), color, 14, 6, 2.2)
            ;[px, py] = [s.x, s.y]
            at = id
          }
        } else if (atWar(game, fleet.owner, this.me) && fleet.ships.some((ship) => SHIPS[ship.type].attack > 0)) {
          const target = fleet.path.findIndex((id) => myColonies.has(id))
          if (target >= 0) {
            let [px, py] = [x, y]
            let lanes = (1 - fleet.progress) * hopLength(game.systems, fleet.systemId, fleet.path[0])
            for (let i = 0; i <= target; i++) {
              const s = game.systems[fleet.path[i]]
              if (i > 0) lanes += hopLength(game.systems, fleet.path[i - 1], fleet.path[i])
              this.dashedLine(paths, px, py, s.x, s.y, 0.8, THREAT_COLOR, 8, 5, 2)
              ;[px, py] = [s.x, s.y]
            }
            const days = Math.max(1, Math.ceil(lanes / fleetSpeed(fleet, owner)))
            const id = fleet.path[target]
            threats.set(id, Math.min(days, threats.get(id) ?? Infinity))
          }
        }
      }
      // Fleets of empires the player is not at war with are no threat: drawn faded.
      const neutral = this.mapMode === 'owners' && fleet.owner !== this.me && !atWar(game, fleet.owner, this.me)
      // The icon: a formation of its ships, pointing where it heads.
      const at = this.camera.worldToScreen(x, y)
      billboards.push({ image: this.fleetIconImage(icon.parts, color, owner.species), x: at.x, y: at.y, angle, pixel: (iconScale / FLEET_ICON_TEXTURE_SCALE) * zoom, alpha: neutral ? NEUTRAL_FLEET_ALPHA : 1 })
      const radius = Math.max(FLEET_SIZE * scale, Math.hypot(icon.length, icon.width) / 2)
      if (selected.has(fleet.id)) {
        const pulse = 0.7 + 0.3 * Math.sin(this.time / 250)
        g.circle(x, y, radius * 1.25).stroke({ width: 1.6 / zoom, color: 0xffffff, alpha: pulse })
      }
      const screen = this.camera.worldToScreen(x, y)
      markers.push({ id: fleet.id, x: screen.x, y: screen.y, r: Math.max(FLEET_HIT_RADIUS, radius * zoom) })
      points.set(fleet.id, { x, y })
    }
    this.fleetBillboards = billboards
    this.fleetsVersion++
    // The labels are drawn with the names: redraw them only when what they say changes.
    const threatsKey = [...threats].map(([id, days]) => id + ':' + days).join('|')
    if (threatsKey !== this.threatsKey) {
      this.threatsKey = threatsKey
      this.threats = [...threats].map(([id, days]) => ({ id, days }))
      this.namesVersion++
    }
    this.drawJumps(game, paths, selected)
    this.drawBases(game, g, selected, markers, points)
    this.fleetMarkers = markers
    this.fleetPoints = points
  }

  /**
   * Free flight: for the player's one selected fleet, faint dotted lines to every system it could fly straight to
   * (canJump) from where it stands, or from its next stop while moving, so the shortcuts on offer show before an order.
   * Only real shortcuts: a straight flight that is faster than the lanes there (in lanes, hopLength against the hops).
   */
  private drawJumps(game: GameState, g: Graphics, selected: ReadonlySet<FleetId>): void {
    if (!game.options.freeFlight || selected.size !== 1) return
    const fleet = game.fleets[[...selected][0]]
    if (!fleet || fleet.owner !== this.me) return
    const from = fleet.path.length > 0 ? fleet.path[0] : fleet.systemId
    const empire = game.empires[this.me]
    const a = game.systems[from]
    for (const id of freeFlightShortcuts(game, empire, from)) {
      const b = game.systems[id]
      this.dashedLine(g, a.x, a.y, b.x, b.y, 0.4, JUMP_COLOR, 2, 6, 1.4)
    }
  }

  /**
   * Space bases: each circles its planet (evenly spaced, while time runs, like the planets themselves), drawn with its
   * species' silhouette. A base fleet's marker is its planet, so it can be clicked and its lasers start there.
   */
  private drawBases(game: GameState, g: Graphics, selected: ReadonlySet<FleetId>, markers: { id: FleetId; x: number; y: number; r: number }[], points: Map<FleetId, { x: number; y: number }>): void {
    const scale = this.bodyScale
    const zoom = this.camera.zoom
    for (const fleet of Object.values(game.fleets)) {
      if (!isBase(fleet) || !this.fleetVisible(fleet)) continue
      const planet = game.systems[fleet.systemId].planetIds.map((id) => game.planets[id]).find((p) => p.colony?.owner === fleet.owner)
      if (!planet) continue
      const owner = game.empires[fleet.owner]
      const system = game.systems[fleet.systemId]
      const at = this.planetOffset(fleet.systemId, scale)
      const [cx, cy] = [system.x + at.x, system.y + at.y]
      const orbit = (PLANET_RADIUS[planet.size] + BASE_ORBIT_GAP) * scale
      const size = BASE_SIZE * scale
      const neutral = this.mapMode === 'owners' && fleet.owner !== this.me && !atWar(game, fleet.owner, this.me)
      const texture = this.baseTexture(mapColor(game, this.me, fleet.owner, this.mapMode), owner.species)
      fleet.ships.forEach((_, i) => {
        const angle = this.trafficTime * BASE_ORBIT_SPEED + (i * Math.PI * 2) / fleet.ships.length
        const [x, y] = [cx + Math.cos(angle) * orbit, cy + Math.sin(angle) * orbit]
        // Bases of empires not at war with the player: dimmed, like their fleets.
        g.texture(texture, neutral ? NEUTRAL_BASE_TINT : 0xffffff, x - size, y - size, size * 2, size * 2)
      })
      if (selected.has(fleet.id)) {
        const pulse = 0.7 + 0.3 * Math.sin(this.time / 250)
        g.circle(cx, cy, orbit + size).stroke({ width: 1.6 / zoom, color: 0xffffff, alpha: pulse })
      }
      const screen = this.camera.worldToScreen(cx, cy)
      markers.push({ id: fleet.id, x: screen.x, y: screen.y, r: Math.max(FLEET_HIT_RADIUS, (orbit + size) * zoom) })
      points.set(fleet.id, { x: cx, y: cy })
    }
  }

  /** A space base's picture, drawn once per colour and species. */
  private baseTexture(color: number, species: Empire['species']): Texture {
    const key = `${species ?? ''}|${color}`
    let texture = this.baseTextures.get(key)
    if (!texture) {
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = BASE_TEXTURE_SIZE
      const ctx = canvas.getContext('2d')!
      ctx.translate(BASE_TEXTURE_SIZE / 2, BASE_TEXTURE_SIZE / 2)
      ctx.rotate(-Math.PI / 2)
      drawShip(ctx, 'spaceBase', BASE_TEXTURE_SIZE * 0.42, color, true, species ?? undefined, BASE_TEXTURE_SIZE * 0.03)
      texture = Texture.from(canvas)
      this.baseTextures.set(key, texture)
    }
    return texture
  }

  /** A fleet icon's picture, drawn once per composition, colour and species (the cache is emptied when it grows large). */
  private fleetIconImage(parts: FleetPart[], color: number, species: Empire['species']): HTMLCanvasElement {
    const key = `${species ?? ''}|${color}|${compositionKey(parts)}`
    let image = this.fleetIconImages.get(key)
    if (!image) {
      // Pictures are cheap to draw again: when there are too many, start afresh.
      if (this.fleetIconImages.size >= FLEET_ICON_CACHE) this.fleetIconImages.clear()
      image = fleetIconCanvas(parts, color, species, FLEET_ICON_TEXTURE_SCALE)
      this.fleetIconImages.set(key, image)
    }
    return image
  }

  /** Where a fleet's marker is on the map (map units), or undefined if it isn't drawn (out of sight). */
  fleetPoint(id: FleetId): { x: number; y: number } | undefined {
    return this.fleetPoints.get(id)
  }

  /** A fleet marker's size on screen, in pixels. */
  get fleetMarkerSize(): number {
    return FLEET_SIZE * this.bodyScale * this.camera.zoom
  }

  /** A dashed line; `dash` and `gap` in screen px (longer dashes mark a leg of free flight, short dots the jumps on offer). */
  private dashedLine(g: Graphics, x1: number, y1: number, x2: number, y2: number, alpha: number, color: number, dashPx = 6, gapPx = 5, widthPx = 1.6): void {
    const zoom = this.camera.zoom
    const length = Math.hypot(x2 - x1, y2 - y1)
    const dash = dashPx / zoom
    const gap = gapPx / zoom
    for (let d = 0; d < length; d += dash + gap) {
      const a = d / length
      const b = Math.min(1, (d + dash) / length)
      g.moveTo(x1 + (x2 - x1) * a, y1 + (y2 - y1) * a).lineTo(x1 + (x2 - x1) * b, y1 + (y2 - y1) * b)
    }
    g.stroke({ width: widthPx / zoom, color, alpha })
  }

  destroy(): void {
    this.starfield.texture.destroy(true)
    this.fog.destroy()
    for (const texture of this.planetTextures.values()) texture.destroy(true)
    for (const texture of this.baseTextures.values()) texture.destroy(true)
    this.fleetIconImages.clear()
  }

  private knowledge(id: SystemId): SystemKnowledge {
    return this.reveal ? 'visible' : this.player ? knowledgeOf(this.player, id) : 'unknown'
  }

  /**
   * The systems' names to show, for the billboard layer: text, colour, the star's point on the map canvas, and how far
   * below it (canvas px) the planet's orbit reaches, so the name goes under it.
   */
  *names(): Generator<{ id: SystemId; text: string; color: number; alpha: number; x: number; y: number; orbit: number; gap: number }> {
    if (!this.systems) return
    const scale = this.bodyScale * this.camera.zoom
    for (const [id, view] of this.views) {
      if (!view.name.shown) continue
      const s = this.systems[id]
      const at = this.camera.worldToScreen(s.x, s.y)
      yield { id, text: view.name.text, color: view.name.color, alpha: view.name.alpha, x: at.x, y: at.y, orbit: PLANET_ORBIT * scale, gap: (LABEL_OFFSET - PLANET_ORBIT) * scale }
    }
  }

  /** Where to show how soon enemies reach the player's colonies: under each threatened system's name. */
  *threatLabels(): Generator<{ id: SystemId; days: number; x: number; y: number; orbit: number; gap: number }> {
    if (!this.systems) return
    const scale = this.bodyScale * this.camera.zoom
    for (const { id, days } of this.threats) {
      const s = this.systems[id]
      const at = this.camera.worldToScreen(s.x, s.y)
      yield { id, days, x: at.x, y: at.y, orbit: PLANET_ORBIT * scale, gap: (LABEL_OFFSET - PLANET_ORBIT) * scale }
    }
  }

  /**
   * Sieges the player is part of, in systems it sees: its own colonies besieged, and colonies besieged by its fleets
   * (stopped in their system, at war with the owner).
   */
  private siegeMarks(game: GameState): { systemId: SystemId; color: number }[] {
    if (this.sieges.game === game) return this.sieges.marks
    const marks: { systemId: SystemId; color: number }[] = []
    for (const planet of Object.values(game.planets)) {
      const colony = planet.colony
      if (!colony || colony.defense > 0 || this.knowledge(planet.systemId) !== 'visible' || !isBesieged(game, planet)) continue
      if (colony.owner === this.me) marks.push({ systemId: planet.systemId, color: SIEGED_COLOR })
      else if (
        atWar(game, colony.owner, this.me) &&
        Object.values(game.fleets).some((f) => f.owner === this.me && f.systemId === planet.systemId && f.path.length === 0)
      )
        marks.push({ systemId: planet.systemId, color: SIEGING_COLOR })
    }
    this.sieges = { game, marks }
    return marks
  }

  /** Star and label size multiplier: stars shrink less than the map when zooming out. */
  private get bodyScale(): number {
    return 1 / Math.sqrt(this.camera.zoom)
  }

  /** New galaxy: one view per system, and reset the camera onto it. */
  private rebuild(game: GameState): void {
    for (const view of this.views.values()) view.container.destroy({ children: true })
    this.views = new Map()
    this.systems = game.systems
    this.knowledgeRef = null // force a redraw
    for (const s of Object.values(game.systems)) {
      const container = new Container()
      container.position.set(s.x, s.y)
      const body = new Graphics()
      const planet = new Sprite({ anchor: 0.5, visible: false })
      container.addChild(body, planet)
      this.systemLayer.addChild(container)
      this.views.set(s.id, { container, body, name: { text: s.name, color: LABEL_EXPLORED, shown: false, alpha: 1 }, planet, drawn: null })
    }
    const xs = Object.values(game.systems).map((s) => s.x)
    const ys = Object.values(game.systems).map((s) => s.y)
    this.camera.bounds = { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) }
    const home = game.systems[game.empires[this.me].homeSystemId]
    this.camera.x = home.x
    this.camera.y = home.y
    this.camera.zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, this.startZoom))
    this.camera.target = null
  }

  /** The hologram grid: lines every GRID_STEP map units over the galaxy and a margin round it, as fine as the lanes. */
  private drawGrid(): void {
    const g = this.grid.clear()
    const b = this.camera.bounds
    if (!b) return
    const snap = (v: number, down: boolean) => (down ? Math.floor(v / GRID_STEP) : Math.ceil(v / GRID_STEP)) * GRID_STEP
    const [x0, x1] = [snap(b.minX - GRID_MARGIN, true), snap(b.maxX + GRID_MARGIN, false)]
    const [y0, y1] = [snap(b.minY - GRID_MARGIN, true), snap(b.maxY + GRID_MARGIN, false)]
    // A soft edge: each cell side as strong as how far inside the galaxy it is (full over it, nothing GRID_MARGIN past its
    // edge, on an ellipse round its bounds), in a few steps so it is a few strokes, not hundreds.
    const [cx, cy] = [(b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2]
    const [rx, ry] = [Math.max(1, (b.maxX - b.minX) / 2), Math.max(1, (b.maxY - b.minY) / 2)]
    const fade = GRID_MARGIN / Math.max(rx, ry)
    const strength = (x: number, y: number) => {
      const out = Math.hypot((x - cx) / rx, (y - cy) / ry) - 1
      return Math.max(0, Math.min(1, 1 - out / fade))
    }
    const steps: [number, number, number, number][][] = Array.from({ length: GRID_FADE_STEPS }, () => [])
    const add = (xa: number, ya: number, xb: number, yb: number) => {
      const k = Math.round(strength((xa + xb) / 2, (ya + yb) / 2) * GRID_FADE_STEPS)
      if (k > 0) steps[k - 1].push([xa, ya, xb, yb])
    }
    for (let x = x0; x <= x1; x += GRID_STEP) for (let y = y0; y < y1; y += GRID_STEP) add(x, y, x, y + GRID_STEP)
    for (let y = y0; y <= y1; y += GRID_STEP) for (let x = x0; x < x1; x += GRID_STEP) add(x, y, x + GRID_STEP, y)
    steps.forEach((segments, i) => {
      if (segments.length === 0) return
      for (const [xa, ya, xb, yb] of segments) g.moveTo(xa, ya).lineTo(xb, yb)
      g.stroke({ width: 1 / this.camera.zoom, color: GRID_COLOR, alpha: (GRID_ALPHA * (i + 1)) / GRID_FADE_STEPS })
    })
  }

  private drawLanes(game: GameState): void {
    this.drawGrid()
    this.drawTerrain(game)
    const g = this.lanes.clear()
    const width = 1.5 / this.camera.zoom
    for (const [a, b] of game.lanes) {
      const ka = this.knowledge(a)
      const kb = this.knowledge(b)
      // Lanes into uncharted space are stubs (below).
      if (ka === 'unknown' || kb === 'unknown') continue
      const [sa, sb] = [game.systems[a], game.systems[b]]
      const alpha = ka === 'visible' || kb === 'visible' ? 0.6 : 0.4
      g.moveTo(sa.x, sa.y).lineTo(sb.x, sb.y).stroke({ width, color: LANE_COLOR, alpha })
    }
    // Where a fleet of the player's is stopped: the routes on into uncharted space, dashed part of the way, a dot
    // at the tip (a target for orders), the system itself hidden.
    this.stubs = this.reveal ? [] : laneStubs(game, (id) => this.knowledge(id), this.parked)
    for (const stub of this.stubs) this.dashedLine(g, stub.fromX, stub.fromY, stub.x, stub.y, 0.45, LANE_COLOR)
    for (const stub of this.stubs) g.circle(stub.x, stub.y, 2.6 * this.bodyScale).fill({ color: STUB_TIP_COLOR, alpha: 0.85 })
  }

  /**
   * Nebulae and asteroid fields in charted space (GameOptions.spaceTerrain): a nebula as a soft violet haze of a few
   * overlapping clouds, an asteroid field as a ring of rocks round the star, each shaped from its system's id.
   */
  private drawTerrain(game: GameState): void {
    const g = this.terrainLayer.clear()
    const lane = medianLaneLength(game.systems)
    for (const s of Object.values(game.systems)) {
      if (!s.terrain || this.knowledge(s.id) === 'unknown') continue
      const rng = new Rng(seedFromString(`${s.id}:terrain`))
      if (s.terrain === 'nebula') {
        for (let i = 0; i < 4; i++) {
          const a = rng.range(0, Math.PI * 2)
          const d = rng.range(0, lane * NEBULA_RADIUS * 0.4)
          const r = lane * NEBULA_RADIUS * rng.range(0.55, 1)
          g.circle(s.x + Math.cos(a) * d, s.y + Math.sin(a) * d, r).fill({ color: NEBULA_COLOR, alpha: 0.06 })
          g.circle(s.x + Math.cos(a) * d, s.y + Math.sin(a) * d, r * 0.6).fill({ color: NEBULA_COLOR, alpha: 0.05 })
        }
      } else {
        const ring = 30 * this.bodyScale
        for (let i = 0; i < 22; i++) {
          const a = (i / 22) * Math.PI * 2 + rng.range(-0.12, 0.12)
          const d = ring * rng.range(0.85, 1.15)
          g.circle(s.x + Math.cos(a) * d, s.y + Math.sin(a) * d, rng.range(0.9, 2) * this.bodyScale).fill({ color: ASTEROID_COLOR, alpha: 0.75 })
        }
      }
    }
  }

  private drawSystems(game: GameState, zoomChanged: boolean): void {
    const scale = this.bodyScale
    for (const s of Object.values(game.systems)) {
      const view = this.views.get(s.id)!
      const knowledge = this.knowledge(s.id)
      const ownerId = knowledge === 'visible' ? this.owners.get(s.id) : undefined
      const owner = ownerId ? mapColor(game, this.me, ownerId, this.mapMode) : null
      // Held by an empire the player is at peace with: no threat, so its name is faded (as its fleets are), unless
      // the diplomacy view colours it by relation anyway.
      const peaceful = this.mapMode === 'owners' && ownerId !== undefined && ownerId !== this.me && !atWar(game, ownerId, this.me)
      // Who holds each planet (in orbit order): the label shows the owner by its colour, so no ring is drawn.
      const holders = knowledge === 'visible' ? s.planetIds.map((pid) => game.planets[pid].colony?.owner ?? null) : []
      const ringColors = holders.map((id) => (id ? mapColor(game, this.me, id, this.mapMode) : null))
      const ring = ringColors.join(',')
      // Its name (a world renamed by its owner gives its system the name: see systemName).
      const name = systemName(game, s.id)
      if (view.name.text !== name) {
        view.name.text = name
        this.namesVersion++
      }
      // Its planet, once charted (a ruin looks like one).
      const first = s.planetIds.length > 0 ? game.planets[s.planetIds[0]] : undefined
      const planetLook = first && knowledge !== 'unknown' ? `${first.type}:${first.ruin ?? ''}:${first.size}` : ''
      if (view.drawn?.knowledge !== knowledge || view.drawn.owner !== owner || view.drawn.ring !== ring || view.drawn.planet !== planetLook || view.drawn.peaceful !== peaceful) {
        view.drawn = { knowledge, owner, ring, planet: planetLook, peaceful }
        view.planet.visible = planetLook !== ''
        if (first && planetLook) view.planet.texture = this.planetTexture(first.type, first.ruin)
        this.placePlanet(view, first, scale)
        const g = view.body.clear()
        // Uncharted: nothing at all (fog of war).
        if (knowledge !== 'unknown') {
          const color = STAR_COLORS[s.star]
          // The planet's orbit, faintly.
          if (planetLook) g.circle(0, 0, PLANET_ORBIT).stroke({ width: 0.8, color: ORBIT_COLOR, alpha: 0.2 })
          g.circle(0, 0, 18).fill({ color, alpha: 0.07 })
          g.circle(0, 0, 10).fill({ color, alpha: 0.16 })
          g.circle(0, 0, 5).fill({ color })
        }
        view.name.shown = knowledge !== 'unknown'
        view.name.color = owner ?? (knowledge === 'visible' ? LABEL_VISIBLE : LABEL_EXPLORED)
        view.name.alpha = peaceful ? NEUTRAL_NAME_ALPHA : 1
        this.namesVersion++
      }
      if (zoomChanged || view.drawn === null) {
        view.body.scale.set(scale)
        this.placePlanet(view, first, scale)
      }
    }
  }

  private drawSelection(game: GameState, selected: SystemId | null): void {
    const g = this.selection.clear()
    const scale = this.bodyScale
    const width = 1.5 / this.camera.zoom
    // Battles the player can see (in sensor range) or is part of: a pulsing red ring with crossed blades.
    for (const battle of Object.values(game.battles)) {
      const involved = battle.sides.some((side) => side.empireId === this.me)
      if (!involved && this.knowledge(battle.systemId) !== 'visible') continue
      const b = game.systems[battle.systemId]
      const pulse = 0.55 + 0.45 * Math.sin(this.time / 180)
      const r = 23 * scale
      g.circle(b.x, b.y, r).stroke({ width: width * 1.6, color: BATTLE_COLOR, alpha: pulse })
      const d = 6 * scale
      const [cx, cy] = [b.x + r * 0.75, b.y - r * 0.75]
      g.moveTo(cx - d, cy - d).lineTo(cx + d, cy + d).moveTo(cx + d, cy - d).lineTo(cx - d, cy + d)
      g.stroke({ width: width * 1.6, color: BATTLE_COLOR, alpha: 0.95 })
    }
    // Megaprojects, seen by everyone: a beacon in the owner's colour. A site's ring fills with its
    // progress and pulses; a machine's is whole and still (a pulse keeps the map redrawing).
    for (const site of game.megaprojects) {
      const ownerId = siteOwner(game, site)
      if (!ownerId) continue
      const s = game.systems[game.planets[site.planetId].systemId]
      const { color } = game.empires[ownerId]
      const done = site.finishedAt !== null
      const r = 28 * scale
      g.circle(s.x, s.y, r).fill({ color, alpha: 0.08 }).stroke({ width, color, alpha: 0.35 })
      const start = -Math.PI / 2
      const alpha = done ? 0.95 : 0.65 + 0.3 * Math.sin(this.time / 350)
      g.moveTo(s.x, s.y - r)
        .arc(s.x, s.y, r, start, start + Math.PI * 2 * Math.min(0.9999, done ? 1 : siteShare(site)))
        .stroke({ width: width * 2.4, color, alpha })
      // A diamond on its left (fleets are drawn above the star).
      const d = 7 * scale
      const cx = s.x - r
      g.poly([cx, s.y - d, cx + d, s.y, cx, s.y + d, cx - d, s.y]).fill({ color, alpha: done ? 1 : 0.5 }).stroke({ width, color: 0xffffff, alpha: 0.9 })
    }
    // Battles on hyperlanes: a smaller pulsing ring where the fleets met.
    for (const battle of game.laneBattles) {
      const [lo, hi] = battle.lane.systems
      const involved = battle.sides.some((side) => side.empireId === this.me) || battle.lane.fleetIds.some((id) => game.fleets[id]?.owner === this.me)
      if (!involved && this.knowledge(lo) !== 'visible' && this.knowledge(hi) !== 'visible') continue
      const [a, b] = [game.systems[lo], game.systems[hi]]
      const x = a.x + (b.x - a.x) * battle.lane.at
      const y = a.y + (b.y - a.y) * battle.lane.at
      const pulse = 0.55 + 0.45 * Math.sin(this.time / 180)
      g.circle(x, y, 15 * scale).stroke({ width: width * 1.6, color: BATTLE_COLOR, alpha: pulse })
    }
    // Sieges: a broken ring turning slowly round the colony, red for the player's own, amber for one it besieges.
    for (const { systemId, color } of this.siegeMarks(game)) {
      const c = game.systems[systemId]
      const r = 28 * scale
      const pulse = 0.55 + 0.4 * Math.sin(this.time / 260)
      const turnBy = this.time / 2400
      const segments = 8
      for (let i = 0; i < segments; i++) {
        const a = turnBy + (i * Math.PI * 2) / segments
        g.moveTo(c.x + Math.cos(a) * r, c.y + Math.sin(a) * r).arc(c.x, c.y, r, a, a + (Math.PI * 2) / segments / 2)
      }
      g.stroke({ width: width * 2, color, alpha: pulse })
    }
    if (this.hoveredSystemId && this.hoveredSystemId !== selected) {
      // An uncharted one (pointed at by a lane's tip): ring its tips, not the hidden system.
      const uncharted = this.knowledge(this.hoveredSystemId) === 'unknown'
      const points = uncharted ? this.stubs.filter((t) => t.systemId === this.hoveredSystemId) : [game.systems[this.hoveredSystemId]]
      for (const h of points) g.circle(h.x, h.y, (uncharted ? 9 : 17) * scale).stroke({ width, color: SELECTION_COLOR, alpha: 0.35 })
    }
    if (selected && this.knowledge(selected) !== 'unknown') {
      const s = game.systems[selected]
      const pulse = 0.65 + 0.35 * Math.sin(this.time / 300)
      g.circle(s.x, s.y, 18 * scale).stroke({ width: width * 1.4, color: SELECTION_COLOR, alpha: pulse })
    }
  }

  /**
   * Patrol ends, drawn over the selection layer (after drawSelection cleared it): the first
   * system picked while picking a patrol, both ends of the selected fleet's patrol, or
   * the post it defends.
   */
  private drawPatrol(game: GameState, selectedFleetId: FleetId | null, pick: GameStore['patrolPick']): void {
    const fleet = selectedFleetId ? game.fleets[selectedFleetId] : undefined
    const ends = pick ? (pick.first ? [pick.first] : []) : fleet?.owner !== this.me ? [] : fleet.patrol ? fleet.patrol.systems : fleet.guard ? [fleet.guard.post] : []
    if (ends.length === 0) return
    const g = this.selection
    const scale = this.bodyScale
    const width = 1.5 / this.camera.zoom
    // An attacked area's post in red, others in amber.
    const color = !pick && fleet?.guard?.attack ? ATTACK_COLOR : PATROL_COLOR
    for (const id of ends) {
      const s = game.systems[id]
      g.circle(s.x, s.y, 21 * scale).stroke({ width: width * 1.4, color, alpha: 0.85 })
    }
  }

  /** A tile of faint background stars (fixed seed, so it looks the same every game). */
  private makeStarfieldTexture(): Texture {
    const size = 512
    const rng = new Rng(20261129)
    const g = new Graphics()
    g.rect(0, 0, size, size).fill({ color: 0x020617 })
    for (let i = 0; i < 260; i++) {
      const r = rng.chance(0.08) ? rng.range(0.9, 1.4) : rng.range(0.35, 0.8)
      const color = rng.pick([0xffffff, 0xcbd5e1, 0xbfdbfe, 0xfde68a])
      g.circle(rng.range(0, size), rng.range(0, size), r).fill({ color, alpha: rng.range(0.25, 0.8) })
    }
    const texture = this.app.renderer.generateTexture({ target: g, frame: new Rectangle(0, 0, size, size) })
    g.destroy()
    return texture
  }
}
