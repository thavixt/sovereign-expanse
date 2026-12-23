// In-memory record of a multiplayer session's traffic, for the dev message inspector
// (DevMultiplayerDebug), from Birdhouse. Never saved.
import { create } from 'zustand'
import type { NetEvent } from './transport'

export const NET_LOG_LIMIT = 500

export type NetLogEntry = NetEvent & { id: number; time: number; bytes: number }

type NetLogStore = {
  entries: NetLogEntry[]
  add: (event: NetEvent) => void
  clear: () => void
}

let nextId = 1

/** Size of a message as JSON, roughly what goes over the wire. */
function byteSize(event: NetEvent): number {
  if (event.kind !== 'sent' && event.kind !== 'received') return 0
  try {
    return new TextEncoder().encode(JSON.stringify(event.data)).length
  } catch {
    return 0
  }
}

export const useNetLog = create<NetLogStore>()((set) => ({
  entries: [],
  // Newest first; the oldest entries drop off past the limit.
  add: (event) =>
    set(({ entries }) => ({
      entries: [{ ...event, id: nextId++, time: Date.now(), bytes: byteSize(event) }, ...entries].slice(0, NET_LOG_LIMIT),
    })),
  clear: () => set({ entries: [] }),
}))
