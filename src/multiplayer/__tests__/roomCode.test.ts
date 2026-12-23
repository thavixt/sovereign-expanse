import { describe, expect, it } from 'vitest'
import { formatRoomCode, isRoomCode, joinLink, parseRoomCode, readJoinCode, ROOM_CODE_LENGTH, roomCodeFrom } from '../roomCode'

const bytes = (values: number[]) => new Uint8Array(values)

describe('roomCodeFrom', () => {
  it('makes a valid code of the right length', () => {
    const code = roomCodeFrom(bytes([0, 1, 2, 3, 4, 5, 6, 7, 8, 255]))
    expect(code).toHaveLength(ROOM_CODE_LENGTH)
    expect(isRoomCode(code)).toBe(true)
  })

  it('is deterministic for the same bytes', () => {
    const b = bytes([9, 8, 7, 6, 5, 4, 3, 2, 1, 0])
    expect(roomCodeFrom(b)).toBe(roomCodeFrom(b))
  })

  it('rejects too few bytes', () => {
    expect(() => roomCodeFrom(bytes([1, 2, 3]))).toThrow()
  })
})

describe('readJoinCode', () => {
  it('reads a code from a join hash', () => {
    expect(readJoinCode('#join=k3j9x2m7qa')).toBe('k3j9x2m7qa')
  })

  it('accepts upper case (retyped links)', () => {
    expect(readJoinCode('#join=K3J9X2M7QA')).toBe('k3j9x2m7qa')
  })

  it('ignores other hashes and malformed codes', () => {
    expect(readJoinCode('')).toBeNull()
    expect(readJoinCode('#rules')).toBeNull()
    expect(readJoinCode('#join=short')).toBeNull()
    expect(readJoinCode('#join=k3j9x2m7q0')).toBeNull() // 0 is not in the alphabet
  })
})

describe('formatRoomCode / parseRoomCode', () => {
  it('shows the code in two groups', () => {
    expect(formatRoomCode('k3j9x2m7qa')).toBe('k3j9x-2m7qa')
  })

  it('reads a code however it was typed or pasted', () => {
    expect(parseRoomCode('k3j9x2m7qa')).toBe('k3j9x2m7qa')
    expect(parseRoomCode('  K3J9X-2M7QA ')).toBe('k3j9x2m7qa')
    expect(parseRoomCode('k3j9x 2m7qa')).toBe('k3j9x2m7qa')
    expect(parseRoomCode(formatRoomCode('k3j9x2m7qa'))).toBe('k3j9x2m7qa')
  })

  it('reads the code out of a whole invite link', () => {
    expect(parseRoomCode('https://example.com/#join=k3j9x2m7qa')).toBe('k3j9x2m7qa')
    expect(parseRoomCode('Join me: https://example.com/#join=k3j9x2m7qa')).toBe('k3j9x2m7qa')
  })

  it('rejects anything else', () => {
    expect(parseRoomCode('')).toBeNull()
    expect(parseRoomCode('hello')).toBeNull()
    expect(parseRoomCode('k3j9x2m7q0')).toBeNull()
    expect(parseRoomCode('https://example.com/#rules')).toBeNull()
  })
})

describe('joinLink', () => {
  it('replaces any existing hash', () => {
    expect(joinLink('https://example.com/app/#old', 'k3j9x2m7qa')).toBe('https://example.com/app/#join=k3j9x2m7qa')
    expect(joinLink('https://localhost:8546/', 'k3j9x2m7qa')).toBe('https://localhost:8546/#join=k3j9x2m7qa')
  })

  it('round-trips through readJoinCode', () => {
    const link = joinLink('https://example.com/', 'abcdefghjk')
    expect(readJoinCode(link.slice(link.indexOf('#')))).toBe('abcdefghjk')
  })
})
