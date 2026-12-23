// An in-memory room for tests (from Birdhouse): the same Transport interface as the Trystero one,
// no network. Delivery is queued and happens on `flush()`, so tests control the order and nothing
// re-enters a handler while it runs. Messages are JSON round-tripped, like the real wire.
import type { PeerRef, Transport } from './transport'

type Member = {
  ref: PeerRef
  message: Set<(data: unknown, from: PeerRef) => void>
  join: Set<(peer: PeerRef) => void>
  leave: Set<(peer: PeerRef) => void>
}

export type MemoryNetwork = {
  /** Connects a new device (`userId`) to the room; everyone already there sees it join. */
  join: (userId: string) => Transport & { peerId: string }
  /** Drops a device without a goodbye (closed tab, lost network). */
  drop: (peerId: string) => void
  /** Delivers queued events until none are left. */
  flush: () => void
  /** Bytes sent so far (JSON), for checking message sizes. */
  bytes: () => number
}

export function createMemoryNetwork(roomCode = 'testroom00'): MemoryNetwork {
  const members = new Map<string, Member>()
  const queue: (() => void)[] = []
  let nextPeer = 1
  let bytes = 0

  const emit = <T extends unknown[]>(handlers: Set<(...args: T) => void>, ...args: T) => {
    for (const h of [...handlers]) h(...args)
  }

  const remove = (peerId: string) => {
    const gone = members.get(peerId)
    if (!gone) return
    members.delete(peerId)
    for (const m of members.values()) queue.push(() => members.has(m.ref.peerId) && emit(m.leave, gone.ref))
  }

  return {
    join: (userId) => {
      const peerId = `peer${nextPeer++}`
      const me: Member = { ref: { peerId, userId }, message: new Set(), join: new Set(), leave: new Set() }
      for (const other of members.values()) {
        queue.push(() => members.has(other.ref.peerId) && emit(other.join, me.ref))
        queue.push(() => members.has(peerId) && emit(me.join, other.ref))
      }
      members.set(peerId, me)

      const subscribe = <H>(set: Set<H>, handler: H) => {
        set.add(handler)
        return () => void set.delete(handler)
      }

      return {
        peerId,
        roomCode,
        send: (data, to) => {
          if (!members.has(peerId)) return
          const wire = JSON.stringify(data)
          for (const target of members.values()) {
            if (target.ref.peerId === peerId || (to !== undefined && target.ref.peerId !== to)) continue
            bytes += wire.length
            // Already sent: it still arrives if the sender leaves right after (a goodbye).
            queue.push(() => members.has(target.ref.peerId) && emit(target.message, JSON.parse(wire), me.ref))
          }
        },
        onMessage: (handler) => subscribe(me.message, handler),
        onPeerJoin: (handler) => subscribe(me.join, handler),
        onPeerLeave: (handler) => subscribe(me.leave, handler),
        leave: async () => remove(peerId),
      }
    },
    drop: remove,
    flush: () => {
      for (let i = 0; queue.length > 0; i++) {
        if (i > 1_000_000) throw new Error('memory network: message loop')
        queue.shift()!()
      }
    },
    bytes: () => bytes,
  }
}
