// The connection between devices (docs/MULTIPLAYER.md). Everything online talks to this small
// `Transport` interface, so tests can use an in-memory one (memoryTransport.ts). The Trystero
// adapter comes here next (plan step 3), and this will be the only file importing Trystero; load it
// with `import('./multiplayer/transport')` so solo games never download it (`import type` is free).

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
