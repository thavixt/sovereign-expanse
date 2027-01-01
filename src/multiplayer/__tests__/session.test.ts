import { describe, expect, it } from 'vitest'
import { edit, OPTIONS } from '../../game/__tests__/helpers'
import { createGame } from '../../game/galaxy/setup'
import { serializeGame } from '../../game/save'
import type { Command, GameMessage, GameState } from '../../game/types'
import { createGuestSession } from '../guest'
import { createHostSession, RESUME_COUNTDOWN_MS, RESUME_WITHOUT_THEM_MS, type HostSeat } from '../host'
import { orderDelay } from '../lockstep'
import { createMemoryNetwork } from '../memoryTransport'
import { HELLO, type OnlineSpeed } from '../protocol'

/** A host, guests and one AI empire in a small galaxy, the game started. */
function room({ guests = 2, speed = 1 as OnlineSpeed, dropFrame = -1 } = {}) {
  const net = createMemoryNetwork()
  let clock = 1_000
  const names = ['Ann', 'Bo', 'Cy'].slice(0, guests)
  const game = createGame({
    ...OPTIONS,
    galaxySize: 'small',
    rivals: 1,
    players: [{ name: 'Host', color: 0x3b82f6 }, ...names.map((name, i) => ({ name, color: [0xef4444, 0x4ade80, 0xfde047][i] }))],
  })
  let hostGame: GameState | null = null
  const hostRejected: GameMessage[] = []
  const seats: HostSeat[] = [{ kind: 'host', name: 'Host' }, ...names.map(() => ({ kind: 'open', name: '' }) as HostSeat), { kind: 'ai', name: 'AI' }]
  const joined = net.join('host-user')
  // `dropFrame`: that frame is lost on the way (to test a guest noticing the gap). `setHoldFrames(true)`: frames are
  // held back until `releaseHeld()` (to test messages arriving out of order).
  let holdFrames = false
  const held: [object, string | undefined][] = []
  const hostTransport = {
    ...joined,
    send: (data: object, to?: string) => {
      const frame = (data as { t: string }).t === 'frame'
      if (frame && (data as { tick: number }).tick === dropFrame) return
      if (frame && holdFrames) return void held.push([data, to])
      joined.send(data, to)
    },
  }
  const setHoldFrames = (on: boolean) => void (holdFrames = on)
  const releaseHeld = () => held.splice(0).forEach(([data, to]) => joined.send(data, to))
  const host = createHostSession({
    transport: hostTransport,
    seats,
    speed,
    getGame: () => hostGame,
    setGame: (g) => void (hostGame = g),
    now: () => clock,
    onRejected: (e) => void hostRejected.push(e),
  })
  const join = (name: string, userId = `${name}-user`) => {
    let g: GameState | null = null
    const transport = net.join(userId)
    const rejected: { error: GameMessage; command: Command | null }[] = []
    const session = createGuestSession({ transport, name, getGame: () => g, setGame: (x) => void (g = x), now: () => clock, onRejected: (error, command) => void rejected.push({ error, command }) })
    return { session, game: () => g!, setGame: (x: GameState) => void (g = x), transport, peerId: transport.peerId, userId, rejected }
  }
  const devices = names.map((n) => join(n))
  net.flush()
  host.start(game)
  net.flush()
  const hostState = () => hostGame!
  /** Changes the host's game behind the session's back (test setup). */
  const setHostGame = (g: GameState) => void (hostGame = g)
  /** Runs `ticks` on the host, delivers everything, and lets every guest catch up. */
  const run = (ticks: number) => {
    for (let i = 0; i < ticks; i++) {
      host.advance(1)
      net.flush()
      for (const d of devices) d.session.pump()
    }
  }
  const tick = (by: number) => (clock += by)
  return { net, host, hostPeerId: hostTransport.peerId, devices, setHoldFrames, releaseHeld, hostState, setHostGame, run, tick, join, hostRejected, game }
}

const scoutOf = (s: GameState, empire: string) => Object.values(s.fleets).find((f) => f.owner === empire)!
const moveScout = (s: GameState, empire: string): Command => {
  const scout = scoutOf(s, empire)
  return { type: 'moveFleet', empireId: empire as never, fleetId: scout.id, to: s.systems[scout.systemId].neighbours[0] }
}
const same = (a: GameState, b: GameState) => expect(serializeGame(a)).toBe(serializeGame(b))

describe('host session: seats', () => {
  it('seats guests as they arrive and starts the game on every device', () => {
    const { host, devices, hostState } = room()
    expect(host.seats().map((s) => s.kind)).toEqual(['host', 'guest', 'guest', 'ai'])
    devices.forEach((d, i) => {
      expect(d.session.state()).toMatchObject({ status: 'playing', you: i + 1, speed: 1 })
      same(d.game(), hostState())
    })
    expect(host.seatInfo()[1]).toMatchObject({ kind: 'guest', name: 'Ann', connected: true, empire: hostState().empireOrder[1] })
  })

  it('refuses a full room, an old version and a kicked device', () => {
    const r = room({ guests: 2 })
    const late = r.join('Dee')
    r.net.flush()
    expect(late.session.state()).toMatchObject({ status: 'refused', refused: 'started' })
    // Kicked: the seat opens, the device is refused from then on (even coming back).
    expect(r.host.kick(1)).toBe(true)
    r.net.flush()
    expect(r.devices[0].session.state()).toMatchObject({ status: 'refused', refused: 'kicked' })
    const again = r.join('Ann', r.devices[0].userId)
    r.net.flush()
    expect(again.session.state().refused).toBe('kicked')
    // Another device takes over the open seat and its empire.
    const newcomer = r.join('Eve')
    r.net.flush()
    expect(newcomer.session.state()).toMatchObject({ status: 'playing', you: 1 })
    // An old version is refused.
    const t = r.net.join('old-user')
    const got: unknown[] = []
    t.onMessage((m) => void got.push(m))
    t.send({ t: 'hello', ...HELLO, protocol: HELLO.protocol + 1, name: 'Old' })
    r.net.flush()
    expect(got).toContainEqual({ t: 'refused', reason: 'version' })
  })
})

describe('host session: orders', () => {
  it('applies a guest order once, at its tick, and every device gets it in the same frame', () => {
    const { devices, hostState, run } = room()
    const ann = devices[0]
    const empire = hostState().empireOrder[1]
    const cmd = moveScout(ann.game(), empire)
    expect(ann.session.order(cmd)).toBe(true)
    run(orderDelay(1))
    expect(scoutOf(hostState(), empire).path).toEqual([])
    run(1)
    expect(scoutOf(hostState(), empire).path).toHaveLength(1)
    for (const d of devices) same(d.game(), hostState())
  })

  it("gives the host's and a guest's orders of the same tick the same delay", () => {
    const { host, devices, hostState, net } = room()
    const frames: { tick: number; commands: unknown[] }[] = []
    const spy = net.join('spy')
    spy.onMessage((m) => {
      const msg = m as { t: string; tick: number; commands: unknown[] }
      if (msg.t === 'frame' && msg.commands.length > 0) frames.push(msg)
    })
    const s = hostState()
    host.order(moveScout(s, s.empireOrder[0]))
    devices[0].session.order(moveScout(s, s.empireOrder[1]))
    net.flush()
    for (let i = 0; i < 5; i++) {
      host.advance(1)
      net.flush()
    }
    expect(frames).toHaveLength(1)
    expect(frames[0]).toMatchObject({ tick: orderDelay(1) + 1 })
    expect(frames[0].commands).toHaveLength(2)
  })

  it('applies a late order at the next tick, and refuses one far ahead or for another empire', () => {
    const { host, devices, hostState, run, net } = room()
    const ann = devices[0]
    const s = hostState()
    // Ann falls behind: the host runs on without delivering.
    for (let i = 0; i < 10; i++) host.advance(1)
    ann.session.order(moveScout(ann.game(), s.empireOrder[1]))
    net.flush()
    expect(host.stats().late).toBe(1)
    run(1)
    expect(scoutOf(hostState(), s.empireOrder[1]).path).toHaveLength(1)
    // Another empire's fleet: refused, with the reason.
    ann.session.order(moveScout(hostState(), s.empireOrder[2]))
    net.flush()
    expect(ann.rejected.at(-1)!.error).toEqual({ key: 'error.notYourEmpire' })
    expect(ann.rejected.at(-1)!.command!.type).toBe('moveFleet')
    // A host-only command: refused.
    ann.session.order({ type: 'handToAi', empireId: s.empireOrder[1], difficulty: 'easy' })
    net.flush()
    expect(ann.rejected.at(-1)!.error).toEqual({ key: 'error.notOnline' })
  })

  it('refuses an order stamped too far ahead, and ignores orders from devices without a seat', () => {
    const { net, host, hostState, hostPeerId, devices } = room({ guests: 1 })
    const s = hostState()
    const cmd = moveScout(s, s.empireOrder[1])
    devices[0].transport.send({ t: 'order', command: cmd, at: s.tick + 1000, id: 99 }, hostPeerId)
    net.flush()
    expect(devices[0].rejected.at(-1)!.error).toEqual({ key: 'error.badOrder' })
    const stranger = net.join('stranger')
    stranger.send({ t: 'order', command: cmd, at: s.tick + 3, id: 1 }, hostPeerId)
    net.flush()
    expect(host.stats().rejected).toBe(1)
  })

  it("refuses the host's orders for another empire, and tells it of one refused at its tick", () => {
    const { host, hostState, run, hostRejected } = room()
    const s = hostState()
    host.order(moveScout(s, s.empireOrder[1]))
    expect(hostRejected).toEqual([{ key: 'error.notYourEmpire' }])
    // The scout is disbanded before the move's tick comes: the move is refused then.
    const scout = scoutOf(s, s.playerId)
    host.order({ type: 'disbandShips', empireId: s.playerId, fleetId: scout.id, shipIds: scout.ships.map((x) => x.id) })
    host.order(moveScout(s, s.playerId))
    run(orderDelay(1) + 1)
    expect(hostRejected).toHaveLength(2)
    expect(scoutOf(hostState(), s.playerId)).toBeUndefined()
  })
})

describe('host session: pausing', () => {
  it('stops every device at the same tick and resumes only when every human is ready, after a countdown', () => {
    const r = room()
    r.run(7)
    r.devices[0].session.pause()
    r.net.flush()
    const at = r.hostState().tick
    expect(r.host.pauseState()).toMatchObject({ paused: true, by: 1, reason: 'player', tick: at })
    expect(r.host.advance(5)).toBe(0)
    r.run(5)
    for (const d of r.devices) {
      expect(d.game().tick).toBe(at)
      expect(d.session.state().pause).toMatchObject({ paused: true, by: 1, tick: at })
    }
    // Two of three ready: still paused.
    r.devices[0].session.ready(true)
    r.devices[1].session.ready(true)
    r.net.flush()
    expect(r.devices[1].session.state().pause.ready).toEqual([1, 2])
    expect(r.host.pauseState().resumeAt).toBeNull()
    // Taking a vote back, then everyone ready: the countdown starts.
    r.devices[1].session.pause()
    r.net.flush()
    expect(r.host.pauseState().ready).toEqual([1])
    r.devices[1].session.ready(true)
    r.host.ready(true)
    r.net.flush()
    expect(r.host.pauseState().resumeAt).toBe(r.tick(0) + RESUME_COUNTDOWN_MS)
    expect(r.devices[0].session.state().pause.resumeAt).toBe(r.tick(0) + RESUME_COUNTDOWN_MS)
    expect(r.host.advance(1)).toBe(0)
    r.tick(RESUME_COUNTDOWN_MS)
    r.run(3)
    expect(r.hostState().tick).toBe(at + 3)
    for (const d of r.devices) {
      expect(d.session.state().pause.paused).toBe(false)
      same(d.game(), r.hostState())
    }
  })

  it('stays paused when a frame from before the pause arrives after it', () => {
    const r = room()
    r.run(7)
    // The last frame before the pause is held back and overtaken by the pause message.
    r.setHoldFrames(true)
    r.host.advance(1)
    r.setHoldFrames(false)
    const at = r.hostState().tick
    r.host.pause()
    r.net.flush()
    r.releaseHeld()
    r.net.flush()
    for (const d of r.devices) {
      d.session.pump()
      expect(d.game().tick).toBe(at)
      expect(d.session.state().pause).toMatchObject({ paused: true, tick: at })
    }
    // Frames after the pause tick do end it.
    r.host.ready(true)
    r.devices.forEach((d) => d.session.ready(true))
    r.net.flush()
    r.tick(RESUME_COUNTDOWN_MS)
    r.run(1)
    for (const d of r.devices) expect(d.session.state().pause.paused).toBe(false)
  })

  it('lets the host resume without the missing votes after two minutes', () => {
    const r = room()
    r.host.pause()
    r.net.flush()
    expect(r.host.pauseState().by).toBe(0)
    expect(r.host.resumeWithoutThem()).toBe(false)
    r.tick(RESUME_WITHOUT_THEM_MS)
    expect(r.host.canResumeWithoutThem()).toBe(true)
    expect(r.host.resumeWithoutThem()).toBe(true)
    r.tick(RESUME_COUNTDOWN_MS)
    expect(r.host.advance(1)).toBe(1)
  })

  it('pauses for a dropped guest, who rejoins with the same device and gets its empire back', () => {
    const r = room()
    r.run(12)
    const ann = r.devices[0]
    r.net.drop(ann.peerId)
    r.net.flush()
    expect(r.host.pauseState()).toMatchObject({ paused: true, by: null, reason: 'disconnected' })
    expect(r.host.seatInfo()[1].connected).toBe(false)
    // Everyone else ready isn't enough while Ann is missing.
    r.devices[1].session.ready(true)
    r.host.ready(true)
    r.net.flush()
    expect(r.host.pauseState().resumeAt).toBeNull()
    // Back with the same device: the game as it is, the seat, and the pause.
    const back = r.join('Ann', ann.userId)
    r.net.flush()
    expect(back.session.state()).toMatchObject({ status: 'playing', you: 1, pause: { paused: true, reason: 'disconnected' } })
    same(back.game(), r.hostState())
    back.session.ready(true)
    r.net.flush()
    expect(r.host.pauseState().resumeAt).not.toBeNull()
  })

  it("a defeated player can't pause or vote, and leaving pauses nothing", () => {
    const r = room()
    const ann = r.devices[0]
    const annEmpire = r.hostState().empireOrder[1]
    // Ann loses her last colony (on the host; guests are put right by the daily hash).
    r.setHostGame(
      edit(r.hostState(), (d) => {
        for (const p of Object.values(d.planets)) if (p.colony?.owner === annEmpire) p.colony = null
      }),
    )
    r.run(1)
    expect(r.hostState().empires[annEmpire].eliminatedAt).not.toBeNull()
    ann.session.pause()
    r.net.flush()
    expect(r.host.pauseState().paused).toBe(false)
    r.net.drop(ann.peerId)
    r.net.flush()
    expect(r.host.pauseState().paused).toBe(false)
    // The vote counts only those still in the game.
    r.host.pause()
    r.devices[1].session.ready(true)
    r.host.ready(true)
    r.net.flush()
    expect(r.host.pauseState().resumeAt).not.toBeNull()
  })

  it('hands a missing player to the AI, and the vote goes on without them', () => {
    const r = room()
    const ann = r.devices[0]
    r.net.drop(ann.peerId)
    r.net.flush()
    expect(r.host.handToAi(1, 'easy')).toBe(true)
    expect(r.host.seats()[1].kind).toBe('ai')
    r.devices[1].session.ready(true)
    r.host.ready(true)
    r.net.flush()
    r.tick(RESUME_COUNTDOWN_MS)
    r.run(1)
    const empire = r.hostState().empires[r.hostState().empireOrder[1]]
    expect(empire).toMatchObject({ isPlayer: false, difficulty: 'easy' })
    same(r.devices[1].game(), r.hostState())
  })
})

describe('guest session: keeping in step', () => {
  it('a desync is caught by the daily hash and repaired with a snapshot', () => {
    const r = room()
    const bo = r.devices[1]
    r.run(3)
    // Bo's game goes out of step (a bug, simulated): its next hash differs.
    bo.setGame(edit(bo.game(), (d) => void (d.empires[d.playerId].credits += 7)))
    r.run(7)
    r.net.flush()
    bo.session.pump()
    expect(r.host.stats().desyncs).toBe(1)
    expect(bo.session.state().desyncs).toBe(1)
    r.run(10)
    same(bo.game(), r.hostState())
    expect(r.host.stats().desyncs).toBe(1)
  })

  it('applies frames as they come, capped per call', () => {
    const r = room({ guests: 1 })
    const ann = r.devices[0]
    for (let i = 0; i < 6; i++) r.host.advance(1)
    r.net.flush()
    expect(ann.session.behind()).toBe(6)
    expect(ann.session.pump(4)).toBe(4)
    expect(ann.session.pump()).toBe(2)
    same(ann.game(), r.hostState())
  })

  it('asks for a snapshot when a frame goes missing', () => {
    const r = room({ guests: 1, dropFrame: 3 })
    const ann = r.devices[0]
    r.host.advance(5)
    r.net.flush()
    // Frames 1 and 2 apply; 3 never came, so Ann stops at 4 and asks for the game as it is.
    expect(ann.session.pump()).toBe(2)
    r.net.flush()
    ann.session.pump()
    same(ann.game(), r.hostState())
    r.run(4)
    same(ann.game(), r.hostState())
  })
})
