import { DEFAULT_ZOOM, MAX_ZOOM, MIN_ZOOM } from './render/camera'
import { clampView, DEFAULT_VIEW } from './render/view'
// Player options (the in-game Options dialog). Kept in the browser by persistence.ts, not in
// the saved game: they belong to the player, not to one game.
import { BUILD_MODES, RANDOM_EVENTS, type BuildMode } from './game/types'

/** How often the game saves itself, in game days. */
export const AUTOSAVE_INTERVALS = [10, 25, 100] as const
export type AutosaveDays = (typeof AUTOSAVE_INTERVALS)[number]

/** What foreign agents did (or failed to do), each in `log.agentsStruck.<name>`. */
export const AGENTS_STRUCK = ['stealResearch', 'sabotageBuilding', 'sabotageShip', 'sabotageProject', 'inciteUnrest', 'failed'] as const

/** "Fight in 2D from": every battle (0), or only those with at least this many ships. */
export const TACTICAL_MIN_SHIPS = [0, 10, 20, 40] as const
export type TacticalMinShips = (typeof TACTICAL_MIN_SHIPS)[number]

/** Events that can pause the game for the player, each with its own option. */
export const AUTO_PAUSE_OPTIONS = ['enemyFleetArrived', 'battleStarted', 'colonyBesieged', 'colonyLost', 'techResearched', 'randomEvent', 'warDeclared', 'consideringWar', 'proposal', 'agentsStruck', 'megaproject', 'empireEliminated', 'dominance'] as const
export type AutoPauseOption = (typeof AUTO_PAUSE_OPTIONS)[number]

/** The log entries behind each auto-pause option. */
export const AUTO_PAUSE_EVENTS: Record<AutoPauseOption, readonly string[]> = {
  enemyFleetArrived: ['log.enemyFleetArrived'],
  battleStarted: ['log.battleStarted', 'log.laneBattleStarted'],
  colonyBesieged: ['log.colonyBesieged', 'log.colonyBombarded'],
  colonyLost: ['log.colonyLost', 'log.colonySeceded'],
  techResearched: ['log.techResearched'],
  randomEvent: RANDOM_EVENTS.map((event) => `log.event.${event}`),
  warDeclared: ['log.warDeclared'],
  consideringWar: ['log.consideringWar', 'log.allianceEnding'],
  proposal: ['log.peaceProposed', 'log.tradeProposed', 'log.allianceProposed', 'log.callToArms', 'log.surrenderOffered'],
  agentsStruck: [...AGENTS_STRUCK.map((outcome) => `log.agentsStruck.${outcome}`), 'log.spiesCaught'],
  megaproject: ['log.megaproject.started', 'log.megaproject.nearlyDone', 'log.megaproject.finished'],
  empireEliminated: ['log.empireEliminated'],
  dominance: ['log.dominanceStarted', 'log.dominanceNear'],
}

export interface Settings {
  /** The game saves itself every this many game days. */
  autosaveDays: AutosaveDays
  /** Save when the window loses focus or the page is hidden (closing the page always saves). */
  saveOnFocusLoss: boolean
  /** Fleets of yours that meet at a system join into one. */
  autoMergeFleets: boolean
  /** Your fleets at a besieged enemy colony invade it on their own once their troops outnumber its defenders. */
  autoInvade: boolean
  /** Battles between your ships and enemy ships are simulated; off: you fight them in 2D. */
  simulatedFleetBattles: boolean
  /** With 2D fleet battles: battles with fewer ships than this (every side's) are simulated anyway; 0: every one in 2D. */
  tacticalMinShips: TacticalMinShips
  /** Invasions (yours, and rivals' of your colonies) are simulated; off: you fight them on the ground in 2D. */
  simulatedGroundBattles: boolean
  /** Which events pause the game. */
  autoPause: Record<AutoPauseOption, boolean>
  /** The map and 2D battles draw at the screen's full pixel density; off: 1 canvas pixel per CSS pixel. */
  sharpGraphics: boolean
  /** The minimap, bottom right of the galaxy map (G shows or hides it). */
  minimap: boolean
  /** The speed 2D battles (fleet and ground) run at, as last chosen in one (1× or 2×). */
  battleSpeed: 1 | 2
  /** The galaxy map's view (render/view.ts): degrees it leans away (↑ / ↓) and is turned (← / →). */
  cameraTilt: number
  cameraRotation: number
  /** The galaxy map's zoom as last left: new and loaded games start at it. */
  cameraZoom: number
  /** Volumes, 0–100 (in steps of VOLUME_STEP). */
  masterVolume: number
  musicVolume: number
  effectsVolume: number
  /** The browser's voice reading the narration beside a cinematic. */
  narrationVolume: number
  /** No sound at all. */
  muted: boolean
  /** Prologues and epilogues with a cinematic are read aloud (the browser's speech synthesis). */
  narration: boolean
  /** Who places a new colony's buildings: ask each time (a dialog), or always this build mode. */
  newColonyBuildMode: 'ask' | BuildMode
  /** Dev builds only: the FPS counter in a game (Options → Dev tools). */
  showFps: boolean
}

/** The volume sliders move in steps of this. */
export const VOLUME_STEP = 5
const VOLUMES = ['masterVolume', 'musicVolume', 'effectsVolume', 'narrationVolume'] as const

export const DEFAULT_SETTINGS: Settings = {
  autosaveDays: 25,
  saveOnFocusLoss: true,
  autoMergeFleets: true,
  autoInvade: false,
  simulatedFleetBattles: false,
  simulatedGroundBattles: false,
  tacticalMinShips: 0,
  autoPause: { enemyFleetArrived: true, battleStarted: true, colonyBesieged: true, colonyLost: true, techResearched: true, randomEvent: true, warDeclared: true, consideringWar: true, proposal: true, agentsStruck: true, megaproject: true, empireEliminated: true, dominance: true },
  sharpGraphics: true,
  minimap: true,
  battleSpeed: 1,
  cameraTilt: DEFAULT_VIEW.tilt,
  cameraRotation: DEFAULT_VIEW.rotation,
  cameraZoom: DEFAULT_ZOOM,
  masterVolume: 70,
  musicVolume: 50,
  effectsVolume: 70,
  narrationVolume: 80,
  muted: false,
  narration: true,
  newColonyBuildMode: 'ask',
  showFps: false,
}

/** Settings from stored JSON: every valid field is kept, anything missing or wrong falls back to its default. */
export function parseSettings(text: string | null): Settings {
  const settings = { ...DEFAULT_SETTINGS, autoPause: { ...DEFAULT_SETTINGS.autoPause } }
  if (!text) return settings
  try {
    const data: unknown = JSON.parse(text)
    if (typeof data !== 'object' || data === null) return settings
    const stored = data as Record<string, unknown>
    if (typeof stored.autoMergeFleets === 'boolean') settings.autoMergeFleets = stored.autoMergeFleets
    if (typeof stored.autoInvade === 'boolean') settings.autoInvade = stored.autoInvade
    if (typeof stored.simulatedFleetBattles === 'boolean') settings.simulatedFleetBattles = stored.simulatedFleetBattles
    if (typeof stored.simulatedGroundBattles === 'boolean') settings.simulatedGroundBattles = stored.simulatedGroundBattles
    if ((TACTICAL_MIN_SHIPS as readonly unknown[]).includes(stored.tacticalMinShips)) settings.tacticalMinShips = stored.tacticalMinShips as TacticalMinShips
    if (typeof stored.saveOnFocusLoss === 'boolean') settings.saveOnFocusLoss = stored.saveOnFocusLoss
    if (typeof stored.sharpGraphics === 'boolean') settings.sharpGraphics = stored.sharpGraphics
    if (typeof stored.minimap === 'boolean') settings.minimap = stored.minimap
    if (stored.battleSpeed === 1 || stored.battleSpeed === 2) settings.battleSpeed = stored.battleSpeed
    if (typeof stored.cameraZoom === 'number' && Number.isFinite(stored.cameraZoom)) settings.cameraZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, stored.cameraZoom))
    if (typeof stored.cameraTilt === 'number' && typeof stored.cameraRotation === 'number' && Number.isFinite(stored.cameraTilt + stored.cameraRotation)) {
      const view = clampView({ tilt: stored.cameraTilt, rotation: stored.cameraRotation })
      settings.cameraTilt = view.tilt
      settings.cameraRotation = view.rotation
    }
    if (typeof stored.muted === 'boolean') settings.muted = stored.muted
    if (typeof stored.narration === 'boolean') settings.narration = stored.narration
    if (typeof stored.showFps === 'boolean') settings.showFps = stored.showFps
    if (stored.newColonyBuildMode === 'ask' || (BUILD_MODES as readonly unknown[]).includes(stored.newColonyBuildMode)) {
      settings.newColonyBuildMode = stored.newColonyBuildMode as Settings['newColonyBuildMode']
    }
    for (const volume of VOLUMES) {
      const value = stored[volume]
      if (typeof value === 'number' && Number.isFinite(value)) settings[volume] = Math.max(0, Math.min(100, Math.round(value / VOLUME_STEP) * VOLUME_STEP))
    }
    if (typeof stored.autoPause === 'object' && stored.autoPause !== null) {
      const pause = stored.autoPause as Record<string, unknown>
      for (const option of AUTO_PAUSE_OPTIONS) if (typeof pause[option] === 'boolean') settings.autoPause[option] = pause[option]
    }
    if ((AUTOSAVE_INTERVALS as readonly unknown[]).includes(stored.autosaveDays)) settings.autosaveDays = stored.autosaveDays as AutosaveDays
  } catch {
    // unreadable: defaults
  }
  return settings
}
