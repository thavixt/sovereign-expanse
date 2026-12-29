// Page Up / Page Down: step through the player's fleets or colonies, depending on what is selected.
import type { EmpireId, Fleet, FleetId, GameState, Planet, PlanetId, SystemId } from '../game/types'
import { isBase } from '../game/fleets/bases'

export interface CycleSelection {
  selectedFleetId: FleetId | null
  selectedSystemId: SystemId | null
  selectedPlanetId: PlanetId | null
}

export type CycleTarget = { kind: 'fleet'; fleet: Fleet } | { kind: 'colony'; planet: Planet; openPlanet: boolean }

/** The player's colonies: the homeworld first, then in the galaxy's order, so the cycle stays put. */
export function playerColonies(game: GameState, me: EmpireId): Planet[] {
  const home = game.empires[me].homeSystemId
  const own = Object.values(game.planets).filter((p) => p.colony?.owner === me)
  return [...own.filter((p) => p.systemId === home), ...own.filter((p) => p.systemId !== home)]
}

/** The player's fleets in the order they were created, as in the fleet list. */
export const playerFleets = (game: GameState, me: EmpireId): Fleet[] => Object.values(game.fleets).filter((f) => f.owner === me && !isBase(f))

/** The item after (`step` 1) or before (−1) `index` in a list of `length`, wrapping; from nothing, the first or the last. */
const stepFrom = (index: number, length: number, step: 1 | -1): number =>
  index < 0 ? (step > 0 ? 0 : length - 1) : (index + step + length) % length

/**
 * What Page Down (`step` 1) or Page Up (−1) moves to: with a planet open, the next of the player's
 * colonies, opened in its place; with a fleet selected, the next of their fleets; otherwise the
 * next of their colonies after the selected system's. Null when there is nothing to step to.
 */
export function cycleTarget(game: GameState, me: EmpireId, selection: CycleSelection, step: 1 | -1): CycleTarget | null {
  const openPlanet = selection.selectedPlanetId !== null
  if (!openPlanet && selection.selectedFleetId) {
    const fleets = playerFleets(game, me)
    if (fleets.length === 0) return null
    const current: FleetId = selection.selectedFleetId
    return { kind: 'fleet', fleet: fleets[stepFrom(fleets.findIndex((f) => f.id === current), fleets.length, step)] }
  }
  const colonies = playerColonies(game, me)
  if (colonies.length === 0) return null
  const index = openPlanet
    ? colonies.findIndex((p) => p.id === selection.selectedPlanetId)
    : colonies.findIndex((p) => p.systemId === selection.selectedSystemId)
  return { kind: 'colony', planet: colonies[stepFrom(index, colonies.length, step)], openPlanet }
}
