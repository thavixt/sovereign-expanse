import { describe, expect, it } from 'vitest'
import { newGame } from '../../game/__tests__/helpers'
import { applyFrame, isHashTick, orderDelay, stateHash, stepOnline } from '../lockstep'
import { cleanName, HELLO, isCommand, parseGuestMessage, parseHostMessage } from '../protocol'
import { edit } from '../../game/__tests__/helpers'
import type { Command } from '../../game/types'

const move = (s = newGame()): Command => {
  const scout = Object.values(s.fleets).find((f) => f.owner === s.playerId)!
  return { type: 'moveFleet', empireId: s.playerId, fleetId: scout.id, to: s.systems[scout.systemId].neighbours[0] }
}

describe('protocol', () => {
  it('accepts well-formed guest messages', () => {
    expect(parseGuestMessage({ t: 'hello', ...HELLO, name: 'Ann' })).toEqual({ t: 'hello', ...HELLO, name: 'Ann' })
    expect(parseGuestMessage({ t: 'order', command: move(), at: 12, id: 1 })).not.toBeNull()
    expect(parseGuestMessage({ t: 'pause' })).toEqual({ t: 'pause' })
    expect(parseGuestMessage({ t: 'ready', ready: true })).toEqual({ t: 'ready', ready: true })
    expect(parseGuestMessage({ t: 'hash', tick: 10, hash: 'deadbeef' })).toEqual({ t: 'hash', tick: 10, hash: 'deadbeef' })
    expect(parseGuestMessage({ t: 'resync' })).toEqual({ t: 'resync' })
  })

  it('rejects malformed ones, unknown tags and unknown commands', () => {
    for (const bad of [null, 'hello', [], { t: 'nope' }, { t: 'hello', protocol: '1', saveVersion: 1, name: 'x' }, { t: 'ready', ready: 'yes' }, { t: 'hash', tick: -1, hash: 'x' }]) {
      expect(parseGuestMessage(bad)).toBeNull()
    }
    expect(parseGuestMessage({ t: 'order', command: { ...move(), type: 'cheat' }, at: 1, id: 1 })).toBeNull()
    expect(parseGuestMessage({ t: 'order', command: { type: 'moveFleet' }, at: 1, id: 1 })).toBeNull()
    expect(parseGuestMessage({ t: 'order', command: move(), at: 1.5, id: 1 })).toBeNull()
    // No functions, no endless nesting: plain data only.
    expect(isCommand({ ...move(), extra: { a: { b: { c: { d: { e: 1 } } } } } })).toBe(false)
    expect(isCommand({ ...move(), n: Infinity })).toBe(false)
  })

  it('checks the host messages, the state of a snapshot included', () => {
    const s = newGame()
    const seats = [{ kind: 'host', name: 'H', connected: true, empire: s.playerId }]
    expect(parseHostMessage({ t: 'start', state: s, speed: 2, seats, you: 0 })).not.toBeNull()
    expect(parseHostMessage({ t: 'start', state: s, speed: 3, seats, you: 0 })).toBeNull()
    expect(parseHostMessage({ t: 'snapshot', state: { ...s, playerId: 'nobody' }, reason: 'desync' })).toBeNull()
    expect(parseHostMessage({ t: 'frame', tick: 5, commands: [{ command: move(s), from: 0 }] })).not.toBeNull()
    expect(parseHostMessage({ t: 'frame', tick: 5, commands: [{ command: move(s) }] })).toBeNull()
    expect(parseHostMessage({ t: 'paused', tick: 5, by: null, reason: 'disconnected', ready: [1] })).not.toBeNull()
    expect(parseHostMessage({ t: 'paused', tick: 5, by: null, reason: 'bored', ready: [] })).toBeNull()
  })

  it('cleans names', () => {
    expect(cleanName('  Ann   of  Tide ', 'P1')).toBe('Ann of Tide')
    expect(cleanName('   ', 'Player 2')).toBe('Player 2')
    expect(cleanName('x'.repeat(40), 'P')).toHaveLength(24)
  })
})

describe('lockstep', () => {
  it('orders wait 0.3 s of real time at every speed', () => {
    expect([orderDelay(1), orderDelay(2), orderDelay(4)]).toEqual([3, 6, 12])
  })

  it('a frame applies its commands, then one tick, as the host did', () => {
    const s = newGame()
    const cmd = move(s)
    const next = applyFrame(s, { t: 'frame', tick: 1, commands: [{ command: cmd, from: 0 }] })
    expect(next.tick).toBe(1)
    expect(next.fleets[(cmd as { fleetId: string }).fleetId as keyof typeof next.fleets].path).toHaveLength(1)
    // A command the rules refuse changes nothing, as on the host.
    const refused = applyFrame(s, { t: 'frame', tick: 1, commands: [{ command: { ...cmd, empireId: s.empireOrder[1] }, from: 0 }] })
    expect(refused).toEqual(stepOnline(s))
  })

  it('hashes the same state the same, and a changed one differently', () => {
    const s = newGame()
    expect(stateHash(s)).toBe(stateHash(structuredClone(s)))
    expect(stateHash(s)).toMatch(/^[0-9a-f]{8}$/)
    expect(stateHash(edit(s, (d) => void (d.empires[d.playerId].credits += 1)))).not.toBe(stateHash(s))
    expect([isHashTick(0), isHashTick(10), isHashTick(15)]).toEqual([true, true, false])
  })
})
