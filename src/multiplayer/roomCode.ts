// Room codes and invite links (docs/MULTIPLAYER.md), from Birdhouse. Pure: randomness is passed in.

/** No look-alikes (0/o, 1/l/i), so a code read aloud or retyped still works. */
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789'
export const ROOM_CODE_LENGTH = 10

const JOIN_PREFIX = '#join='

/** A random room code. `bytes` must hold at least ROOM_CODE_LENGTH random bytes. */
export function roomCodeFrom(bytes: Uint8Array): string {
  if (bytes.length < ROOM_CODE_LENGTH) throw new Error('roomCodeFrom: not enough random bytes')
  let code = ''
  for (let i = 0; i < ROOM_CODE_LENGTH; i++) code += ALPHABET[bytes[i] % ALPHABET.length]
  return code
}

/** A new room code from the browser's crypto RNG (UI randomness, not the game's seeded RNG). */
export function newRoomCode(): string {
  return roomCodeFrom(crypto.getRandomValues(new Uint8Array(ROOM_CODE_LENGTH)))
}

export function isRoomCode(code: string): boolean {
  return code.length === ROOM_CODE_LENGTH && [...code].every((c) => ALPHABET.includes(c))
}

/** The room code in a URL hash like `#join=k3j9x2m7qa`, or null. */
export function readJoinCode(hash: string): string | null {
  if (!hash.startsWith(JOIN_PREFIX)) return null
  const code = hash.slice(JOIN_PREFIX.length).toLowerCase()
  return isRoomCode(code) ? code : null
}

/** A code as shown to people: two groups of five (`k3j9x-2m7qa`), easier to read out and retype. */
export function formatRoomCode(code: string): string {
  return `${code.slice(0, 5)}-${code.slice(5)}`
}

/**
 * A room code from whatever a player pasted or typed: a whole invite link, or the code itself
 * in any case, with or without the dash or spaces. The installed app (PWA) has no address bar,
 * so typing or pasting the code is how it joins. Null if it isn't a code.
 */
export function parseRoomCode(text: string): string | null {
  const trimmed = text.trim()
  const hash = trimmed.indexOf('#')
  if (hash >= 0) return readJoinCode(trimmed.slice(hash))
  const code = trimmed.toLowerCase().replace(/[\s-]/g, '')
  return isRoomCode(code) ? code : null
}

/**
 * The invite link for a room: `href` (the current page) with its hash replaced.
 * The code lives in the hash, which browsers never send to the web server.
 */
export function joinLink(href: string, code: string): string {
  const base = href.split('#')[0]
  return `${base}${JOIN_PREFIX}${code}`
}
