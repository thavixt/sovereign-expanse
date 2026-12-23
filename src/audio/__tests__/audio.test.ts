import { afterEach, describe, expect, it, vi } from 'vitest'
import { compose } from '../compose'
import { commandSound, EVENT_SOUNDS, eventSounds, fleetArrived, soundOfEntry } from '../gameSounds'
import { pieceFor } from '../useAudio'
import { DEFAULT_SETTINGS, parseSettings } from '../../settings'
import { edit, newGame, playerFleets } from '../../game/__tests__/helpers'
import { createMission } from '../../game/campaign/campaign'
import { logEvent } from '../../game/state'
import type { GameState, SystemId } from '../../game/types'
import enUS from '../../i18n/en-us.json'

type Dict = { [k: string]: string | Dict }
const flatten = (dict: Dict, prefix = ''): string[] =>
  Object.entries(dict).flatMap(([k, v]) => (typeof v === 'string' ? [`${prefix}${k}`] : flatten(v, `${prefix}${k}.`)))
const keys = flatten(enUS as Dict)
const NAMES = { empire: 'The Brood', rival: 'The Warden' }

describe('sound settings', () => {
  it('default to audible, and keep stored volumes in steps of 5 from 0 to 100', () => {
    expect(parseSettings(null)).toMatchObject({ masterVolume: 70, musicVolume: 50, effectsVolume: 70, muted: false })
    const stored = parseSettings(JSON.stringify({ masterVolume: 33, musicVolume: 250, effectsVolume: -4, muted: true }))
    expect(stored).toMatchObject({ masterVolume: 35, musicVolume: 100, effectsVolume: 0, muted: true })
    expect(parseSettings(JSON.stringify({ masterVolume: 'loud', muted: 1 }))).toMatchObject({ masterVolume: DEFAULT_SETTINGS.masterVolume, muted: false })
  })
})

describe('event sounds', () => {
  it('name only log keys that exist', () => {
    for (const [, patterns] of EVENT_SOUNDS) {
      for (const pattern of patterns) expect(pattern.endsWith('.') ? keys.some((k) => k.startsWith(pattern)) : keys.includes(pattern), pattern).toBe(true)
    }
  })

  it('give each entry the first matching sound', () => {
    expect(soundOfEntry('log.colonyLost')).toBe('loss')
    expect(soundOfEntry('log.event.epidemic')).toBe('danger')
    expect(soundOfEntry('log.event.alloyCache')).toBe('news')
    expect(soundOfEntry('log.mission.failed')).toBe('spy')
    expect(soundOfEntry('log.giftSent')).toBeNull()
    // Each superweapon has its own blast.
    expect(soundOfEntry('log.atomicBombDropped')).toBe('nuke')
    expect(soundOfEntry('log.colonyShattered')).toBe('shatter')
    expect(soundOfEntry('log.bomberDetonated')).toBe('bomberBlast')
  })

  it('play only the player’s entries, one per kind, the most important first, two at most', () => {
    const s = newGame()
    const rival = s.empireOrder.find((id) => id !== s.playerId)!
    const log = (state: GameState, empireId: GameState['playerId'], key: string) => logEvent(state, empireId, { key })
    let after = log(s, s.playerId, 'log.techResearched')
    after = log(after, s.playerId, 'log.colonyLost')
    after = log(after, s.playerId, 'log.colonyLost')
    after = log(after, rival, 'log.warDeclared')
    after = log(after, s.playerId, 'log.event.alloyCache')
    expect(eventSounds(s, after, s.playerId)).toEqual(['loss', 'research'])
    expect(eventSounds(after, after, s.playerId)).toEqual([])
  })

  it('hear the player’s fleets arrive', () => {
    const s = newGame()
    const fleet = playerFleets(s)[0]
    const moving = edit(s, (d) => void (d.fleets[fleet.id].path = [fleet.systemId]))
    expect(fleetArrived(moving, s, s.playerId)).toBe(true)
    expect(fleetArrived(s, moving, s.playerId)).toBe(false)
    const patrolling = edit(s, (d) => void (d.fleets[fleet.id].patrol = { systems: [fleet.systemId, fleet.systemId], heading: 0 }))
    expect(fleetArrived(moving, patrolling, s.playerId)).toBe(false)
  })

  it('give orders their sounds', () => {
    const s = newGame()
    const fleetId = playerFleets(s)[0].id
    expect(commandSound({ type: 'moveFleet', empireId: s.playerId, fleetId, to: 's1' as SystemId })).toBe('engage')
    expect(commandSound({ type: 'bombard', empireId: s.playerId, fleetId, planetId: null })).toBeNull()
    expect(commandSound({ type: 'setResearch', empireId: s.playerId, tech: null })).toBeNull()
  })
})

describe('music', () => {
  it('is the same for the same seed, and different for another', () => {
    expect(compose('expanse', 5, 200)).toEqual(compose('expanse', 5, 200))
    expect(compose('expanse', 5, 200)).not.toEqual(compose('expanse', 6, 200))
  })

  it('has a drone and a chord at the start, and battle music has a beat', () => {
    const first = compose('expanse', 1, 1)[0].map((n) => n.instrument)
    expect(first).toEqual(expect.arrayContaining(['drone', 'pad']))
    const bars = compose('battle', 1, 64)
    for (let bar = 0; bar < 4; bar++) expect(bars[bar * 16].some((n) => n.instrument === 'kick'), `bar ${bar}`).toBe(true)
  })

  it('cues end, pieces go on', () => {
    expect(compose('victory', 1, 64).slice(32).flat()).toEqual([])
    expect(compose('title', 1, 512).slice(448).flat().length).toBeGreaterThan(0)
  })

  it('follows the screen', () => {
    const s = newGame()
    expect(pieceFor({ game: null, me: null, endScreenOpen: false })).toBe('title')
    expect(pieceFor({ game: s, me: s.playerId, endScreenOpen: false })).toBe('expanse')
    const battle = { ...s, pendingBattles: [s.empires[s.playerId].homeSystemId] }
    expect(pieceFor({ game: battle, me: battle.playerId, endScreenOpen: false })).toBe('battle')
    const won: GameState = { ...s, outcome: { result: 'victory', tick: s.tick } }
    expect(pieceFor({ game: won, me: won.playerId, endScreenOpen: true })).toBe('victory')
    expect(pieceFor({ game: { ...won, outcome: { result: 'defeat', tick: 0 } }, me: s.playerId, endScreenOpen: true })).toBe('defeat')
    expect(pieceFor({ game: won, me: won.playerId, endScreenOpen: false })).toBe('expanse')
  })

  it('plays the story piece under a narrated cinematic, and only there', () => {
    const hatching = createMission('hatching', 'normal', NAMES)
    expect(hatching.campaign?.story).toBe('intro')
    expect(pieceFor({ game: hatching, me: hatching.playerId, endScreenOpen: false })).toBe('story')
    // The briefing has no cinematic.
    expect(pieceFor({ game: { ...hatching, campaign: { ...hatching.campaign!, story: 'briefing' } }, me: hatching.playerId, endScreenOpen: false })).toBe('expanse')
    expect(compose('story', 1, 256).flat().some((n) => n.instrument === 'pad')).toBe(true)
  })
})

describe('the engine without Web Audio', () => {
  afterEach(() => vi.resetModules())

  it('does nothing, and nothing breaks', async () => {
    const engine = await import('../engine')
    engine.unlockAudio()
    expect(engine.audioReady()).toBe(false)
    expect(engine.playSound('click')).toBe(false)
    engine.setVolumes({ master: 1, music: 1, effects: 1, muted: false })
    engine.setPageVisible(false)
  })
})
