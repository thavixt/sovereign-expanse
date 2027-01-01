import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { newColonyModes, newElimination, newPlayerEntry, newRandomEvent, ownOrders, shouldAutoPause, useGameStore } from '../store/gameStore'
import { logEvent } from '../game/state'
import type { EmpireId, GameState, PlanetId } from '../game/types'
import { DEFAULT_SETTINGS } from '../settings'

const options = { seed: 'log', galaxySize: 'small', rivals: 1, difficulty: 'normal', empireName: 'Readers', empireColor: 0x3b82f6 } as const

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
    expect(shouldAutoPause(before, after, DEFAULT_SETTINGS.autoPause, before.playerId)).toBe(true)
    expect(shouldAutoPause(before, after, { ...DEFAULT_SETTINGS.autoPause, techResearched: false }, before.playerId)).toBe(false)
    // Rivals' events never pause the game.
    const rival = Object.keys(before.empires).find((id) => id !== before.playerId) as EmpireId
    const theirs = logEvent(before, rival, { key: 'log.techResearched', params: { tech: 'efficientMining' } })
    expect(shouldAutoPause(before, theirs, DEFAULT_SETTINGS.autoPause, before.playerId)).toBe(false)
  })
})

describe('random events', () => {
  it('pause the game and are shown, if the option is on', () => {
    useGameStore.getState().newGame(options)
    const before = useGameStore.getState().game!
    const after = logEvent(before, before.playerId, { key: 'log.event.tradeWindfall', params: { amount: 50 } })
    expect(shouldAutoPause(before, after, DEFAULT_SETTINGS.autoPause, before.playerId)).toBe(true)
    expect(shouldAutoPause(before, after, { ...DEFAULT_SETTINGS.autoPause, randomEvent: false }, before.playerId)).toBe(false)
    expect(newRandomEvent(before, after, before.playerId)).toBe(after.log.at(-1)!.id)
    // Not other entries, nor rivals' events.
    expect(newRandomEvent(before, logEvent(before, before.playerId, { key: 'log.techResearched', params: { tech: 'efficientMining' } }), before.playerId)).toBeNull()
    const rival = Object.keys(before.empires).find((id) => id !== before.playerId) as EmpireId
    expect(newRandomEvent(before, logEvent(before, rival, { key: 'log.event.tradeWindfall', params: { amount: 50 } }), before.playerId)).toBeNull()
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

  it('opens a charted system’s planet view on a double click, not an uncharted one’s', () => {
    useGameStore.getState().newGame(options)
    const game = useGameStore.getState().game!
    const home = Object.values(game.planets).find((p) => p.colony?.owner === game.playerId)!
    useGameStore.setState({ selectedSystemId: null, selectedPlanetId: null })
    useGameStore.getState().openSystem(home.systemId)
    expect(useGameStore.getState()).toMatchObject({ selectedSystemId: home.systemId, selectedPlanetId: home.id })

    const player = game.empires[game.playerId]
    const uncharted = Object.keys(game.systems).find((id) => !(id in player.knowledge))! as typeof home.systemId
    useGameStore.setState({ selectedPlanetId: null })
    useGameStore.getState().openSystem(uncharted)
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
    expect(newColonyModes(before, after, 'ask', before.playerId)).toEqual({ orders: [], ask: [planetId] })
    expect(newColonyModes(before, after, 'manual', before.playerId)).toEqual({ orders: [], ask: [] })
    expect(newColonyModes(before, after, 'defense', before.playerId).orders).toEqual([{ type: 'setBuildMode', empireId: before.playerId, planetId, mode: 'defense' }])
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

  it('give the starting colonies of a new game the default, unless it is ask or manual', () => {
    const homeModes = () => {
      const game = useGameStore.getState().game!
      return Object.values(game.planets).filter((p) => p.colony?.owner === game.playerId).map((p) => p.colony!.buildMode ?? 'manual')
    }
    useGameStore.setState({ settings: { ...DEFAULT_SETTINGS, newColonyBuildMode: 'defense' } })
    useGameStore.getState().newGame(options)
    expect(homeModes()).toEqual(['defense'])
    // Rivals' colonies are left alone.
    const game = useGameStore.getState().game!
    expect(Object.values(game.planets).some((p) => p.colony && p.colony.owner !== game.playerId && p.colony.buildMode)).toBe(false)

    useGameStore.setState({ settings: { ...DEFAULT_SETTINGS, newColonyBuildMode: 'ask' } })
    useGameStore.getState().newGame(options)
    expect(homeModes()).toEqual(['manual'])
    useGameStore.setState({ settings: DEFAULT_SETTINGS })
  })
})

describe('war warnings', () => {
  it('pause the game and are shown, if the option is on', () => {
    useGameStore.getState().newGame(options)
    const before = useGameStore.getState().game!
    const rival = before.empireOrder.find((id) => id !== before.playerId)!
    const after = logEvent(before, before.playerId, { key: 'log.consideringWar', params: { empire: rival } })
    expect(newPlayerEntry(before, after, 'log.consideringWar', before.playerId)).toBe(after.log.at(-1)!.id)
    expect(shouldAutoPause(before, after, DEFAULT_SETTINGS.autoPause, before.playerId)).toBe(true)
    expect(shouldAutoPause(before, after, { ...DEFAULT_SETTINGS.autoPause, consideringWar: false }, before.playerId)).toBe(false)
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

describe('several humans: the empire this device commands', () => {
  const duo = { ...options, rivals: 1, players: [{ name: 'Readers', color: 0x3b82f6 }, { name: 'Writers', color: 0xef4444 }] }

  it('starts as the player, and switches to another human empire', () => {
    useGameStore.getState().newGame(duo)
    const game = useGameStore.getState().game!
    const [host, guest, ai] = game.empireOrder
    expect(useGameStore.getState().me).toBe(host)
    useGameStore.getState().setMe(guest)
    const s = useGameStore.getState()
    expect(s.me).toBe(guest)
    expect(s.selectedSystemId).toBe(game.empires[guest].homeSystemId)
    // An AI empire is no device's.
    useGameStore.getState().setMe(ai)
    expect(useGameStore.getState().me).toBe(guest)
  })

  it('gives orders for, and hears of, its own empire only', () => {
    useGameStore.getState().newGame(duo)
    const game = useGameStore.getState().game!
    const [host, guest] = game.empireOrder
    useGameStore.getState().setMe(guest)
    const scout = Object.values(game.fleets).find((f) => f.owner === guest)!
    useGameStore.getState().sendFleets(game.systems[scout.systemId].neighbours[0])
    expect(useGameStore.getState().game!.fleets[scout.id].path).toEqual([]) // nothing selected yet
    useGameStore.getState().selectFleet(scout.id)
    useGameStore.getState().sendFleets(game.systems[scout.systemId].neighbours[0])
    expect(useGameStore.getState().game!.fleets[scout.id].path).toHaveLength(1)
    // The host's scout can't be selected into an order from here.
    const theirs = Object.values(game.fleets).find((f) => f.owner === host)!
    useGameStore.getState().toggleFleet(theirs.id)
    expect(useGameStore.getState().fleetGroup).toEqual([])
    // Log entries pause the game for the device whose empire they are about.
    const after = logEvent(game, guest, { key: 'log.techResearched', params: { tech: 'efficientMining' } })
    expect(shouldAutoPause(game, after, DEFAULT_SETTINGS.autoPause, guest)).toBe(true)
    expect(shouldAutoPause(game, after, DEFAULT_SETTINGS.autoPause, host)).toBe(false)
  })

  it('works out its own orders (new colonies) for its empire, through one function', () => {
    useGameStore.getState().newGame(duo)
    const before = useGameStore.getState().game!
    const [host, guest] = before.empireOrder
    const free = Object.values(before.planets).find((p) => !p.colony && p.type !== 'gas' && !p.ruin)!
    const home = Object.values(before.planets).find((p) => p.colony?.owner === guest)!
    const after = { ...before, planets: { ...before.planets, [free.id]: { ...free, colony: { ...home.colony!, population: 1 } } } }
    const given: string[] = []
    const settings = { ...DEFAULT_SETTINGS, newColonyBuildMode: 'economy' as const }
    const { state } = ownOrders(before, after, guest, settings, (s, command) => {
      given.push(`${command.type}:${command.empireId}`)
      return s
    })
    expect(given).toEqual([`setBuildMode:${guest}`])
    expect(state).toBe(after)
    expect(ownOrders(before, after, host, settings).state).toBe(after)
  })
})

describe('online: what the store does after each frame', () => {
  /** The rival homeworld besieged by our fleet with a transport, enough to take it. */
  const siege = () => {
    useGameStore.getState().newGame(options)
    const base = useGameStore.getState().game!
    const rival = base.empireOrder[1]
    const planet = Object.values(base.planets).find((p) => p.colony?.owner === rival)!
    const game: GameState = structuredClone(base)
    game.fleets = {}
    game.planets[planet.id].colony!.population = 2
    game.planets[planet.id].colony!.defense = 0
    game.fleets['mine' as never] = {
      id: 'mine' as never,
      owner: base.playerId,
      ships: [{ id: 'mine-0' as never, type: 'troopTransport', hull: 30 }],
      systemId: planet.systemId,
      path: [],
      progress: 0,
    }
    return game
  }

  it("sends the store's own orders once instead of applying them, and never pauses", () => {
    const game = siege()
    const sent: { type: string; auto: boolean }[] = []
    const paused: number[] = []
    const online = { role: 'guest' as const, order: (c: { type: string }, auto = false) => void sent.push({ type: c.type, auto }), pause: () => void paused.push(1), leave: () => {} }
    useGameStore.getState().updateSettings({ autoInvade: true })
    useGameStore.getState().enterOnline(game, game.playerId, online)
    // Frame after frame, the invasion is sent once (it takes effect after the order delay).
    let next = { ...game, tick: game.tick + 1 }
    useGameStore.getState().onlineFrame(next)
    next = { ...next, tick: next.tick + 1 }
    useGameStore.getState().onlineFrame(next)
    expect(sent).toEqual([{ type: 'invade', auto: true }])
    expect(useGameStore.getState().game!.planets).toBe(game.planets) // nothing applied here
    // Still pending 30 ticks later: sent again.
    useGameStore.getState().onlineFrame({ ...next, tick: next.tick + 30 })
    expect(sent).toHaveLength(2)
    // Speed keys do nothing online; pause (Space, 0) goes to the session.
    useGameStore.getState().setSpeed(4)
    useGameStore.getState().setSpeed(0)
    useGameStore.getState().togglePause()
    expect(useGameStore.getState().speed).toBe(0)
    expect(paused).toHaveLength(2)
  })

  it('opens a random event without pausing, and closing it runs nothing', () => {
    const game = siege()
    const online = { role: 'host' as const, order: () => {}, pause: () => {}, leave: () => {} }
    useGameStore.getState().enterOnline(game, game.playerId, online)
    const next = logEvent({ ...game, tick: game.tick + 1 }, game.playerId, { key: 'log.event.tradeWindfall', params: { amount: 50 } })
    useGameStore.getState().onlineFrame(next)
    expect(useGameStore.getState().randomEventId).toBe(next.log.at(-1)!.id)
    useGameStore.getState().closeRandomEvent(true)
    expect(useGameStore.getState()).toMatchObject({ randomEventId: null, speed: 0 })
  })
})

describe('an empire out of the game', () => {
  it('opens the announcement for a rival that falls, not for our own defeat or once the game is over', () => {
    useGameStore.getState().newGame({ ...options, rivals: 2 })
    const before = useGameStore.getState().game!
    const me = before.playerId
    const rival = before.empireOrder[1]
    const fallen = (s: GameState, id: EmpireId) => s.empireOrder.reduce((acc, e) => logEvent(acc, e, { key: 'log.empireEliminated', params: { empire: id } }), s)
    const after = fallen(before, rival)
    expect(newElimination(before, after, me)).toBe(after.log.filter((e) => e.empireId === me).at(-1)!.id)
    expect(newElimination(before, fallen(before, me), me)).toBeNull()
    expect(newElimination(before, { ...after, outcome: { result: 'victory', tick: after.tick } }, me)).toBeNull()
    // Issuing an order that ends a rival opens it too; Space (closeTopPanel) closes it.
    useGameStore.setState({ game: after, eliminatedId: newElimination(before, after, me) })
    expect(useGameStore.getState().closeTopPanel()).toBe(true)
    expect(useGameStore.getState().eliminatedId).toBeNull()
  })
})
