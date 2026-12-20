import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { newColonyModes, newPlayerEntry, newRandomEvent, shouldAutoPause, useGameStore } from '../store/gameStore'
import { logEvent } from '../game/state'
import type { EmpireId, GameState, PlanetId } from '../game/types'
import { DEFAULT_SETTINGS } from '../settings'

const options = { seed: 'log', galaxySize: 'small', rivals: 1, difficulty: 'normal', empireName: 'Readers', empireColor: 0x38bdf8 } as const

beforeEach(() => {
  const data = new Map<string, string>()
  vi.stubGlobal('localStorage', { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) })
})
afterEach(() => vi.unstubAllGlobals())

const playerEntries = () => {
  const game = useGameStore.getState().game!
  return game.log.filter((e) => e.empireId === game.playerId)
}
/** Something happens to the player: one more entry in their log. */
const newEntry = () => {
  const game = useGameStore.getState().game!
  useGameStore.setState({ game: logEvent(game, game.playerId, { key: 'log.techResearched', params: { tech: 'efficientMining' } }) })
}
const unread = () => playerEntries().filter((e) => e.id > useGameStore.getState().logSeenId).length

describe('event log state', () => {
  it('counts events as unread until the log is opened or closed', () => {
    useGameStore.getState().newGame(options)
    useGameStore.setState({ eventLogOpen: false })
    expect(unread()).toBe(0)

    newEntry()
    expect(unread()).toBe(1)

    useGameStore.getState().toggleEventLog() // open: everything seen
    expect(useGameStore.getState().eventLogOpen).toBe(true)
    expect(unread()).toBe(0)

    newEntry()
    useGameStore.getState().toggleEventLog() // close: what arrived while open is seen too
    expect(useGameStore.getState().eventLogOpen).toBe(false)
    expect(unread()).toBe(0)
  })

  it('treats a continued game’s old events as seen', () => {
    useGameStore.getState().newGame(options)
    newEntry()
    const saved = useGameStore.getState().game!
    useGameStore.getState().quitToMenu()
    useGameStore.getState().continueGame(saved)
    expect(playerEntries().length).toBeGreaterThan(0)
    expect(unread()).toBe(0)
  })
})

describe('auto-pause', () => {
  it('pauses only for the events turned on in the options', () => {
    useGameStore.getState().newGame(options)
    const before = useGameStore.getState().game!
    const after = logEvent(before, before.playerId, { key: 'log.techResearched', params: { tech: 'efficientMining' } })
    expect(shouldAutoPause(before, after, DEFAULT_SETTINGS.autoPause)).toBe(true)
    expect(shouldAutoPause(before, after, { ...DEFAULT_SETTINGS.autoPause, techResearched: false })).toBe(false)
    // Rivals' events never pause the game.
    const rival = Object.keys(before.empires).find((id) => id !== before.playerId) as EmpireId
    const theirs = logEvent(before, rival, { key: 'log.techResearched', params: { tech: 'efficientMining' } })
    expect(shouldAutoPause(before, theirs, DEFAULT_SETTINGS.autoPause)).toBe(false)
  })
})

describe('random events', () => {
  it('pause the game and are shown, if the option is on', () => {
    useGameStore.getState().newGame(options)
    const before = useGameStore.getState().game!
    const after = logEvent(before, before.playerId, { key: 'log.event.tradeWindfall', params: { amount: 50 } })
    expect(shouldAutoPause(before, after, DEFAULT_SETTINGS.autoPause)).toBe(true)
    expect(shouldAutoPause(before, after, { ...DEFAULT_SETTINGS.autoPause, randomEvent: false })).toBe(false)
    expect(newRandomEvent(before, after)).toBe(after.log.at(-1)!.id)
    // Not other entries, nor rivals' events.
    expect(newRandomEvent(before, logEvent(before, before.playerId, { key: 'log.techResearched', params: { tech: 'efficientMining' } }))).toBeNull()
    const rival = Object.keys(before.empires).find((id) => id !== before.playerId) as EmpireId
    expect(newRandomEvent(before, logEvent(before, rival, { key: 'log.event.tradeWindfall', params: { amount: 50 } }))).toBeNull()
  })

  it('close their dialog, resuming time only when asked', () => {
    useGameStore.getState().newGame(options)
    useGameStore.setState({ speed: 0, resumeSpeed: 2, randomEventId: 7 })
    useGameStore.getState().closeRandomEvent(false)
    expect(useGameStore.getState()).toMatchObject({ randomEventId: null, speed: 0 })
    useGameStore.setState({ randomEventId: 7 })
    useGameStore.getState().closeRandomEvent(true)
    expect(useGameStore.getState()).toMatchObject({ randomEventId: null, speed: 2 })
  })
})

describe('selection', () => {
  it('keeps the player’s fleet selected when a system is tapped on a touch screen', () => {
    useGameStore.getState().newGame(options)
    const game = useGameStore.getState().game!
    const fleet = Object.values(game.fleets).find((f) => f.owner === game.playerId)!
    const other = game.systems[fleet.systemId].neighbours[0]
    useGameStore.getState().selectFleet(fleet.id)
    useGameStore.getState().selectSystem(other, true)
    expect(useGameStore.getState()).toMatchObject({ selectedSystemId: other, selectedFleetId: fleet.id })
    // A click (mouse) selects the system alone.
    useGameStore.getState().selectSystem(other)
    expect(useGameStore.getState().selectedFleetId).toBeNull()
    // Rivals' fleets are never kept.
    const rivalFleet = Object.values(game.fleets).find((f) => f.owner !== game.playerId)!
    useGameStore.getState().selectFleet(rivalFleet.id)
    useGameStore.getState().selectSystem(other, true)
    expect(useGameStore.getState().selectedFleetId).toBeNull()
  })
})

describe('keyboard actions', () => {
  it('F sends the selected fleet to the hovered system, or else to the open system panel', () => {
    useGameStore.getState().newGame(options)
    const game = useGameStore.getState().game!
    const fleet = Object.values(game.fleets).find((f) => f.owner === game.playerId)!
    const [a, b] = game.systems[fleet.systemId].neighbours
    const destination = () => {
      const f = useGameStore.getState().game!.fleets[fleet.id]
      return f.path.at(-1) ?? f.systemId
    }
    useGameStore.setState({ selectedFleetId: fleet.id, selectedSystemId: a, hoveredSystemId: b ?? a })
    useGameStore.getState().sendSelectedFleet()
    expect(destination()).toBe(b ?? a)
    useGameStore.setState({ hoveredSystemId: null })
    useGameStore.getState().sendSelectedFleet()
    expect(destination()).toBe(a)
    // No fleet selected: nothing happens.
    useGameStore.setState({ selectedFleetId: null, hoveredSystemId: fleet.systemId })
    useGameStore.getState().sendSelectedFleet()
    expect(destination()).toBe(a)
  })

  it('P opens and closes the planet of the selected system, never an uncharted one', () => {
    useGameStore.getState().newGame(options)
    const game = useGameStore.getState().game!
    const home = Object.values(game.planets).find((p) => p.colony?.owner === game.playerId)!
    useGameStore.setState({ selectedSystemId: home.systemId, selectedPlanetId: null })
    useGameStore.getState().togglePlanet()
    expect(useGameStore.getState().selectedPlanetId).toBe(home.id)
    useGameStore.getState().togglePlanet()
    expect(useGameStore.getState().selectedPlanetId).toBeNull()

    const player = game.empires[game.playerId]
    const uncharted = Object.keys(game.systems).find((id) => !(id in player.knowledge))!
    useGameStore.setState({ selectedSystemId: uncharted as typeof home.systemId })
    useGameStore.getState().togglePlanet()
    expect(useGameStore.getState().selectedPlanetId).toBeNull()
  })
})

describe('the Space key', () => {
  it('closes the topmost panel, the menu first, and says when none was open', () => {
    useGameStore.getState().newGame(options)
    const game = useGameStore.getState().game!
    const home = Object.values(game.planets).find((p) => p.colony?.owner === game.playerId)!
    useGameStore.setState({ optionsOpen: true, researchOpen: true, selectedPlanetId: home.id })
    const close = () => useGameStore.getState().closeTopPanel()
    expect(close()).toBe(true)
    expect(useGameStore.getState()).toMatchObject({ optionsOpen: false, researchOpen: true })
    expect(close()).toBe(true)
    expect(useGameStore.getState()).toMatchObject({ researchOpen: false, selectedPlanetId: home.id })
    expect(close()).toBe(true)
    expect(useGameStore.getState().selectedPlanetId).toBeNull()
    // Nothing left: Space pauses instead.
    expect(close()).toBe(false)
  })

  it('closes a planet opened from the colonies table before the table', () => {
    useGameStore.getState().newGame(options)
    const game = useGameStore.getState().game!
    const home = Object.values(game.planets).find((p) => p.colony?.owner === game.playerId)!
    useGameStore.setState({ overviewOpen: true, selectedPlanetId: home.id })
    const close = () => useGameStore.getState().closeTopPanel()
    expect(close()).toBe(true)
    expect(useGameStore.getState()).toMatchObject({ overviewOpen: true, selectedPlanetId: null })
    expect(close()).toBe(true)
    expect(useGameStore.getState().overviewOpen).toBe(false)
    expect(close()).toBe(false)
  })
})

describe('build modes of new colonies', () => {
  const found = (s: GameState): GameState => {
    const free = Object.values(s.planets).find((p) => !p.colony && p.type !== 'gas' && !p.ruin)!
    const home = Object.values(s.planets).find((p) => p.colony?.owner === s.playerId)!
    return { ...s, planets: { ...s.planets, [free.id]: { ...free, colony: { ...home.colony!, population: 1 } } } }
  }

  it('ask about founded colonies, or give them the default', () => {
    useGameStore.getState().newGame(options)
    const before = useGameStore.getState().game!
    const after = found(before)
    const planetId = Object.keys(after.planets).find((id) => after.planets[id as PlanetId].colony && !before.planets[id as PlanetId].colony) as PlanetId
    expect(newColonyModes(before, after, 'ask')).toEqual({ orders: [], ask: [planetId] })
    expect(newColonyModes(before, after, 'manual')).toEqual({ orders: [], ask: [] })
    expect(newColonyModes(before, after, 'defense').orders).toEqual([{ type: 'setBuildMode', empireId: before.playerId, planetId, mode: 'defense' }])
  })

  it('apply the choice, remember it if asked, and let time run again', () => {
    useGameStore.getState().newGame(options)
    const game = found(useGameStore.getState().game!)
    const planetId = Object.keys(game.planets).find((id) => game.planets[id as PlanetId].colony?.owner === game.playerId && game.planets[id as PlanetId].colony!.population === 1) as PlanetId
    useGameStore.setState({ game, buildModeQueue: [planetId], speed: 0, resumeSpeed: 2 })
    useGameStore.getState().chooseBuildMode('economy', true, true)
    const s = useGameStore.getState()
    expect(s.game!.planets[planetId].colony!.buildMode).toBe('economy')
    expect(s.settings.newColonyBuildMode).toBe('economy')
    expect(s).toMatchObject({ buildModeQueue: [], speed: 2 })
  })
})

describe('war warnings', () => {
  it('pause the game and are shown, if the option is on', () => {
    useGameStore.getState().newGame(options)
    const before = useGameStore.getState().game!
    const rival = before.empireOrder.find((id) => id !== before.playerId)!
    const after = logEvent(before, before.playerId, { key: 'log.consideringWar', params: { empire: rival } })
    expect(newPlayerEntry(before, after, 'log.consideringWar')).toBe(after.log.at(-1)!.id)
    expect(shouldAutoPause(before, after, DEFAULT_SETTINGS.autoPause)).toBe(true)
    expect(shouldAutoPause(before, after, { ...DEFAULT_SETTINGS.autoPause, consideringWar: false })).toBe(false)
    useGameStore.setState({ game: after, warWarningId: after.log.at(-1)!.id, speed: 0, resumeSpeed: 2 })
    expect(useGameStore.getState().closeTopPanel()).toBe(true)
    expect(useGameStore.getState()).toMatchObject({ warWarningId: null, speed: 2 })
  })
})

describe('the end of the game', () => {
  it('waits for a superweapon’s blast before showing the end screen', () => {
    vi.useFakeTimers()
    try {
      useGameStore.getState().newGame(options)
      const game = structuredClone(useGameStore.getState().game!)
      const rival = game.empireOrder[1]
      const target = Object.values(game.planets).find((p) => p.colony?.owner === rival)!
      game.empires[game.playerId].atomicBombs = 1
      game.empires[game.playerId].knowledge[target.systemId] = 'visible'
      useGameStore.setState({ game })
      expect(useGameStore.getState().issue({ type: 'dropAtomicBomb', empireId: game.playerId, planetId: target.id })).toBe(true)
      expect(useGameStore.getState().game!.outcome?.result).toBe('victory')
      expect(useGameStore.getState().endScreenOpen).toBe(false)
      vi.advanceTimersByTime(4000)
      expect(useGameStore.getState().endScreenOpen).toBe(true)
    } finally {
      vi.useRealTimers()
    }
  })
})
