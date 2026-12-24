// Lanes into uncharted space. Uncharted systems are never drawn (fog of war), so a lane from a charted
// system to one is drawn only part of the way: a stub, whose tip stands for the system it leads to (a fleet
// can be sent there by its tip) without giving away where that system is.

import type { SystemKnowledge } from '../game/galaxy/visibility'
import type { GameState, SystemId } from '../game/types'

/** How much of a lane into uncharted space is drawn, from its charted end. */
export const STUB_SHARE = 0.4

export interface LaneStub {
  /** The uncharted system the lane leads to. */
  systemId: SystemId
  /** The charted end (map units). */
  fromX: number
  fromY: number
  /** The tip (map units). */
  x: number
  y: number
}

/** Every lane from a charted system into an uncharted one, as a stub. */
export function laneStubs(game: GameState, knowledge: (id: SystemId) => SystemKnowledge): LaneStub[] {
  const stubs: LaneStub[] = []
  for (const [a, b] of game.lanes) {
    const ka = knowledge(a)
    const kb = knowledge(b)
    if ((ka === 'unknown') === (kb === 'unknown')) continue
    const [from, to] = ka === 'unknown' ? [game.systems[b], game.systems[a]] : [game.systems[a], game.systems[b]]
    stubs.push({ systemId: to.id, fromX: from.x, fromY: from.y, x: from.x + (to.x - from.x) * STUB_SHARE, y: from.y + (to.y - from.y) * STUB_SHARE })
  }
  return stubs
}
