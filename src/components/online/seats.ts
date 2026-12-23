// Who is who in an online game, for the in-game screens (the pause bar, the menu's Online section).
import type { GameState } from '../../game/types'
import type { Seat } from '../../multiplayer/protocol'

/** A human's seat whose empire is still in the game (the AI's, the fallen and watchers don't vote or pause). */
export function inPlay(game: GameState, seat: Seat): boolean {
  if ((seat.kind !== 'host' && seat.kind !== 'guest') || !seat.empire) return false
  const empire = game.empires[seat.empire]
  return !!empire && empire.isPlayer && empire.eliminatedAt === null
}

/** The seats that vote on resuming: humans in play whose device is there. */
export const voters = (game: GameState, seats: readonly Seat[]): number[] => seats.flatMap((s, i) => (inPlay(game, s) && s.connected ? [i] : []))

/** Humans in play whose device is gone: the vote waits for them. */
export const missing = (game: GameState, seats: readonly Seat[]): number[] => seats.flatMap((s, i) => (inPlay(game, s) && !s.connected ? [i] : []))

/** A seat's name in the game: its empire's (it may have been renamed), else the seat's. */
export const seatName = (game: GameState, seat: Seat): string => (seat.empire ? game.empires[seat.empire]?.name : undefined) ?? seat.name
