// Space bases (SHIPS.spaceBase): ships that never leave the planet they were built at. Each empire's
// bases at a planet keep a fleet of their own, which takes no move, merge (with other ships), patrol,
// guard or other travelling orders, and fights like any fleet docked there. A colony can't be invaded
// while its owner's armed bases are in orbit, and bases are scuttled once their owner has no colony in
// their system any more (captured, seceded, bombed or shattered).
import { BASES_PER_PLANET, isStationary } from '../data/ships'
import { fleetAttack, fleetsAt, logEvent } from '../state'
import type { EmpireId, Fleet, GameMessage, GameState, Planet, ShipType, SystemId } from '../types'

/** A fleet of space bases (they are never mixed with ships that move). */
export const isBase = (fleet: Fleet): boolean => fleet.ships.some((s) => isStationary(s.type))

/** An empire's base fleet at a system, if it has one. */
export const baseFleetAt = (state: GameState, systemId: SystemId, owner: EmpireId): Fleet | undefined =>
  fleetsAt(state, systemId).find((f) => f.owner === owner && isBase(f))

/** Space bases its owner has at a planet: in orbit and queued at its Shipyard. */
export function basesAt(state: GameState, planet: Planet): number {
  const owner = planet.colony?.owner
  if (!owner) return 0
  const inOrbit = baseFleetAt(state, planet.systemId, owner)?.ships.filter((s) => isStationary(s.type)).length ?? 0
  return inOrbit + planet.colony!.shipQueue.filter((o) => isStationary(o.ship)).length
}

/** Why another ship of this type can't be queued at the planet (only space bases have a limit there). */
export const baseLimitReached = (state: GameState, planet: Planet, ship: ShipType): GameMessage | null =>
  isStationary(ship) && basesAt(state, planet) >= BASES_PER_PLANET ? { key: 'error.baseLimit', params: { max: BASES_PER_PLANET } } : null

/** True while the colony's owner has armed space bases above it (no invasion until they are destroyed). */
export function basesDefend(state: GameState, planet: Planet): boolean {
  const owner = planet.colony?.owner
  if (!owner) return false
  const fleet = baseFleetAt(state, planet.systemId, owner)
  return !!fleet && fleetAttack(fleet) > 0
}

/** Removes the space bases of every empire that no longer holds a colony in their system, telling it. */
export function scuttleOrphanBases(state: GameState): GameState {
  let s = state
  for (const fleet of Object.values(state.fleets)) {
    if (!isBase(fleet)) continue
    const holds = state.systems[fleet.systemId].planetIds.some((id) => state.planets[id].colony?.owner === fleet.owner)
    if (holds) continue
    const fleets = { ...s.fleets }
    delete fleets[fleet.id]
    s = logEvent({ ...s, fleets }, fleet.owner, { key: 'log.basesScuttled', params: { system: fleet.systemId, count: fleet.ships.length } }, fleet.systemId)
  }
  return s
}
