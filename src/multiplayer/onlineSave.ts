// What survives a reload in an online game (docs/MULTIPLAYER.md, "Disconnects and resuming"), from
// Birdhouse. Pure: the format and its validation; storage lives in src/persistence.ts.
//
// - The host saves the whole session (room, seats, lobby, full game), so it can reopen the same room;
//   guests find it again by greeting every new peer, and the host knows them by `userId`.
// - A guest saves only which room it was in and its name: the host has the game.
import { isGameState, SAVE_VERSION } from '../game/save'
import type { GameState } from '../game/types'
import type { HostSeat } from './host'
import { MAX_NAME_LENGTH, ONLINE_SPEEDS, PROTOCOL_VERSION, type LobbyOptions } from './protocol'
import { isRoomCode } from './roomCode'

export type HostedGame = {
  roomCode: string
  /** Guests' `peerId`s are always null in a save: their connections don't survive a reload. */
  seats: HostSeat[]
  lobby: LobbyOptions
  game: GameState
}

export type JoinedGame = { roomCode: string; name: string }

/** Both formats depend on the game state's shape and the protocol, so either version change drops them. */
const VERSION = { save: SAVE_VERSION, protocol: PROTOCOL_VERSION }

type Obj = Record<string, unknown>
const isObject = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)
const sameVersion = (v: unknown) => isObject(v) && v.save === VERSION.save && v.protocol === VERSION.protocol
const isName = (v: unknown): v is string => typeof v === 'string' && v.length <= 100

function isHostSeat(v: unknown): v is HostSeat {
  if (!isObject(v) || !isName(v.name)) return false
  if (v.kind === 'guest') return typeof v.userId === 'string' && v.userId.length > 0 && v.peerId === null
  return v.kind === 'host' || v.kind === 'ai' || v.kind === 'open'
}

const isLobby = (v: unknown): v is LobbyOptions =>
  isObject(v) && typeof v.galaxySize === 'string' && typeof v.seed === 'string' && (ONLINE_SPEEDS as readonly unknown[]).includes(v.speed)

export function serializeHostedGame(hosted: HostedGame): string {
  const seats = hosted.seats.map((s) => (s.kind === 'guest' ? { ...s, peerId: null } : s))
  return JSON.stringify({ version: VERSION, ...hosted, seats })
}

/** A saved hosted game, or null for missing, outdated or malformed data. */
export function deserializeHostedGame(text: string | null): HostedGame | null {
  if (!text) return null
  try {
    const data: unknown = JSON.parse(text)
    if (!isObject(data) || !sameVersion(data.version)) return null
    const { roomCode, seats, lobby, game } = data
    if (typeof roomCode !== 'string' || !isRoomCode(roomCode)) return null
    if (!Array.isArray(seats) || !seats.every(isHostSeat) || seats[0]?.kind !== 'host') return null
    if (!isLobby(lobby) || !isGameState(game) || game.empireOrder.length !== seats.length || game.outcome) return null
    return { roomCode, seats, lobby, game }
  } catch {
    return null
  }
}

export function serializeJoinedGame(joined: JoinedGame): string {
  return JSON.stringify({ version: VERSION, ...joined })
}

export function deserializeJoinedGame(text: string | null): JoinedGame | null {
  if (!text) return null
  try {
    const data: unknown = JSON.parse(text)
    if (!isObject(data) || !sameVersion(data.version)) return null
    const { roomCode, name } = data
    if (typeof roomCode !== 'string' || !isRoomCode(roomCode) || typeof name !== 'string' || name.length > MAX_NAME_LENGTH) return null
    return { roomCode, name }
  } catch {
    return null
  }
}
