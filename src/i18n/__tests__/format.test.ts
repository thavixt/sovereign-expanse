import { describe, expect, it } from 'vitest'
import { formatAmount, formatMessage, planetName, systemName } from '../message'
import { createGame } from '../../game/galaxy/setup'
import type { PlanetId, SystemId } from '../../game/types'

describe('formatAmount', () => {
  it('shows amounts below a thousand as they are, rounded down', () => {
    expect(formatAmount(0)).toBe('0')
    expect(formatAmount(214.9)).toBe('214')
    expect(formatAmount(999.99)).toBe('999')
  })

  it('shows thousands as k, with one decimal below 100k', () => {
    expect(formatAmount(1000)).toBe('1k')
    expect(formatAmount(1234)).toBe('1.2k')
    expect(formatAmount(12_399)).toBe('12.3k')
    expect(formatAmount(99_999)).toBe('99.9k')
    expect(formatAmount(123_456)).toBe('123k')
    expect(formatAmount(999_999)).toBe('999k')
  })

  it('shows millions as M', () => {
    expect(formatAmount(1_250_000)).toBe('1.2M')
    expect(formatAmount(250_000_000)).toBe('250M')
  })

  it('keeps the sign of debts', () => {
    expect(formatAmount(-40)).toBe('−40')
    expect(formatAmount(-2500)).toBe('−2.5k')
  })
})

describe('place names', () => {
  const game = createGame({ seed: 'names', galaxySize: 'small', rivals: 1, difficulty: 'normal', empireName: 'Namers', empireColor: 0x38bdf8 })
  const home = Object.values(game.planets).find((p) => p.colony?.owner === game.playerId)!
  const system = game.systems[home.systemId]

  it('a lone planet goes by its system’s name, without a numeral', () => {
    expect(planetName(game, home)).toBe(system.name)
    expect(systemName(game, system.id)).toBe(system.name)
  })

  it('a numeral only where a system has several planets', () => {
    const crowded = { ...game, systems: { ...game.systems, [system.id]: { ...system, planetIds: [home.id, 'p-extra' as PlanetId] } } }
    expect(planetName(crowded, { ...home, orbit: 2 })).toBe(`${system.name} III`)
  })

  it('a colony’s own name is the planet’s, and its system’s while it is the only planet there', () => {
    const renamed = { ...home, name: 'New Hope' }
    const named = { ...game, planets: { ...game.planets, [home.id]: renamed } }
    expect(planetName(named, renamed)).toBe('New Hope')
    expect(systemName(named, system.id)).toBe('New Hope')
  })
})

describe('formatMessage', () => {
  it('names every empire, system and planet a message mentions, whatever its param is called', async () => {
    const { default: i18n } = await import('../index')
    const game = createGame({ seed: 'names', galaxySize: 'small', rivals: 1, difficulty: 'normal', empireName: 'Test Dominion', empireColor: 0x38bdf8 })
    const [me, rival] = game.empireOrder
    const war = formatMessage(i18n.t, { key: 'log.warDeclared', params: { empire: rival, target: me } }, game)
    expect(war).toContain('Test Dominion')
    expect(war).not.toContain(me)
    const [a, b] = Object.keys(game.systems) as SystemId[]
    const lane = formatMessage(i18n.t, { key: 'log.laneBattleStarted', params: { system: a, other: b } }, game)
    expect(lane).toContain(systemName(game, b))
    // Other values pass through as they are.
    expect(formatMessage(i18n.t, { key: 'log.giftSent', params: { empire: rival, amount: 100 } }, game)).toContain('100')
  })
})
