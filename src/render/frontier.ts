// Lanes into uncharted space. Uncharted systems are never drawn (fog of war), but where the player has a fleet
// stopped next to one, the lane to it is drawn part of the way: a stub, whose tip stands for the system it leads
// to (the fleet can be sent there by its tip) without giving away where that system is.

import { isBase } from '../game/fleets/bases'
import type { SystemKnowledge } from '../game/galaxy/visibility'
import type { EmpireId, GameState, SystemId } from '../game/types'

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

/** The systems where an empire has a fleet stopped that can move (space bases can't). */
export function parkedSystems(game: GameState, empireId: EmpireId): Set<SystemId> {
  const parked = new Set<SystemId>()
  for (const fleet of Object.values(game.fleets)) {
    if (fleet.owner === empireId && fleet.path.length === 0 && !isBase(fleet)) parked.add(fleet.systemId)
  }
  return parked
}

/** Every lane from a charted system in `from` (where a fleet is parked) into an uncharted one, as a stub. */
export function laneStubs(game: GameState, knowledge: (id: SystemId) => SystemKnowledge, from: ReadonlySet<SystemId>): LaneStub[] {
  const stubs: LaneStub[] = []
  for (const [a, b] of game.lanes) {
    const ka = knowledge(a)
    const kb = knowledge(b)
    if ((ka === 'unknown') === (kb === 'unknown')) continue
    const [start, end] = ka === 'unknown' ? [game.systems[b], game.systems[a]] : [game.systems[a], game.systems[b]]
    if (!from.has(start.id)) continue
    stubs.push({ systemId: end.id, fromX: start.x, fromY: start.y, x: start.x + (end.x - start.x) * STUB_SHARE, y: start.y + (end.y - start.y) * STUB_SHARE })
  }
  return stubs
}
