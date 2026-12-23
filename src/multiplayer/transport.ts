// The connection between devices (docs/MULTIPLAYER.md), from Birdhouse. The only file importing
// Trystero: everything else talks to the small `Transport` interface, so tests can use an in-memory
// one (memoryTransport.ts). Load it with `import('./multiplayer/transport')` so solo games never
// download Trystero; `import type` from here is free.
import { joinRoom, type JsonValue } from 'trystero'

/**
 * The other end of a connection. `peerId` changes on every connection; `userId` is Trystero's
 * identity for the browser (a key pair kept in IndexedDB and proven during the handshake), so it
 * survives reloads and another peer can't claim it.
 */
export type PeerRef = { peerId: string; userId: string }

export type Unsubscribe = () => void

export type Transport = {
  roomCode: string
  /** Sends a JSON-serializable message to one peer, or to everyone when `to` is omitted. */
  send: (data: object, to?: string) => void
  /** Incoming data is untrusted: parse it (protocol.ts) before use. */
  onMessage: (handler: (data: unknown, from: PeerRef) => void) => Unsubscribe
  onPeerJoin: (handler: (peer: PeerRef) => void) => Unsubscribe
  onPeerLeave: (handler: (peer: PeerRef) => void) => Unsubscribe
  leave: () => Promise<void>
}

/** Everything that happens on a connection, for debugging (the dev message inspector, netLog.ts). */
export type NetEvent =
  | { kind: 'sent'; to: string | null; data: unknown }
  | { kind: 'received'; from: string; data: unknown }
  | { kind: 'peerJoin'; peerId: string; userId: string }
  | { kind: 'peerLeave'; peerId: string; userId: string }
  | { kind: 'error'; message: string }

const APP_ID = 'sovereign-expanse'

/**
 * Joins a room over Trystero (Nostr relays for the handshake, then direct WebRTC between browsers;
 * public STUN servers, no TURN). `onEvent` sees every message and peer change; it must not throw.
 */
export function connect(roomCode: string, onEvent?: (event: NetEvent) => void): Transport {
  // The room code is also the password: it encrypts the handshake on the public relays.
  const room = joinRoom({ appId: APP_ID, password: roomCode }, roomCode)
  const channel = room.makeAction<JsonValue>('msg')

  room.onError((error) => onEvent?.({ kind: 'error', message: `${error.code}: ${error.message}` }))
  room.onPeerJoin(({ peerId, userId }) => onEvent?.({ kind: 'peerJoin', peerId, userId }))
  room.onPeerLeave(({ peerId, userId }) => onEvent?.({ kind: 'peerLeave', peerId, userId }))
  channel.onMessage((data, { peerId }) => onEvent?.({ kind: 'received', from: peerId, data }))

  return {
    roomCode,
    send: (data, to) => {
      onEvent?.({ kind: 'sent', to: to ?? null, data })
      // Our messages are plain JSON objects; Trystero's JsonValue type can't express optional fields.
      channel.send(data as JsonValue, to ? { target: to } : undefined).catch((err: unknown) => {
        onEvent?.({ kind: 'error', message: `send failed: ${String(err)}` })
      })
    },
    onMessage: (handler) => channel.onMessage((data, { peerId, userId }) => handler(data, { peerId, userId })),
    onPeerJoin: (handler) => room.onPeerJoin(({ peerId, userId }) => handler({ peerId, userId })),
    onPeerLeave: (handler) => room.onPeerLeave(({ peerId, userId }) => handler({ peerId, userId })),
    leave: () => room.leave(),
  }
}
