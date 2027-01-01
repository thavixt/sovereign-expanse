// Defense turrets: small guns at the corners of a colony's buildings (not a Fortress's, which has its own four),
// after the Defense Turrets research. Each corner holds one (a bit of Tile.turrets); a turret is queued and paid like
// a building, and goes when its building goes. In an invasion each fights as an immobile tank (tactical/ground.ts)
// and counts as TURRET.troops defenders in a simulated one (combat.ts). Numbers in TURRET.
import { BUILDINGS, TURRET } from '../data/buildings'
import type { ConstructionOrder, EmpireId, GameMessage, GameState, PlanetId, Tile } from '../types'
import { cantPay, priceFor } from './money'

/** The bit of a corner in Tile.turrets. */
const bit = (corner: number) => 1 << corner

export const hasTurret = (tile: Tile, corner: number): boolean => ((tile.turrets ?? 0) & bit(corner)) !== 0

/** How many turrets stand on a tile. */
export function turretCount(tile: Tile): number {
  let n = 0
  for (let c = 0; c < TURRET.corners; c++) if (hasTurret(tile, c)) n++
  return n
}

/** A tile with a turret added at `corner`. */
export const withTurret = (tile: Tile, corner: number): Tile => ({ ...tile, turrets: (tile.turrets ?? 0) | bit(corner) })

/** A tile whose building is gone, and its turrets with it. */
export function clearTile(tile: Tile): Tile {
  const { turrets: _gone, ...rest } = tile
  return { ...rest, building: null, builtAt: 0 }
}

/** A queued order's price and days: a building's, or a turret's (refunds, rushing). */
export const orderDef = (order: ConstructionOrder): { credits: number; alloys: number; days: number } =>
  order.building === 'turret' ? TURRET : BUILDINGS[order.building]

export function validateBuildTurret(
  state: GameState,
  cmd: { empireId: EmpireId; planetId: PlanetId; tile: number; corner: number },
): GameMessage | null {
  const empire = state.empires[cmd.empireId]
  const planet = state.planets[cmd.planetId]
  if (!planet) return { key: 'error.notFound' }
  if (planet.colony?.owner !== cmd.empireId) return { key: 'error.notYourColony' }
  if (!empire.techs.includes('defenseTurrets')) return { key: 'error.needsTech', params: { tech: 'defenseTurrets' } }
  if (!Number.isInteger(cmd.corner) || cmd.corner < 0 || cmd.corner >= TURRET.corners) return { key: 'error.badOrder' }
  const tile = planet.surface[cmd.tile]
  if (!tile) return { key: 'error.notFound' }
  if (!tile.building) return { key: 'error.noBuilding' }
  if (tile.building === 'defenseBattery') return { key: 'error.noTurretHere' }
  const queued = planet.colony.construction.some((o) => o.building === 'turret' && o.tile === cmd.tile && o.corner === cmd.corner)
  if (queued || hasTurret(tile, cmd.corner)) return { key: 'error.turretThere' }
  return cantPay(empire, priceFor(empire, TURRET))
}
