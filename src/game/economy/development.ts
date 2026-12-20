// Developing a colony: levels bought with credits (roads, schools, garrisons), each raising its
// morale and its maximum defense (in moraleOf and maxDefense). The price doubles with every level, so
// a rich empire late in a game always has something worth buying, and the AI spends its treasury on
// it too. Stability, not income: income would only pile up more credits.
import { DEVELOPMENT } from '../data/economy'
import { isBesieged, logEvent, withPlanet } from '../state'
import type { EmpireId, GameMessage, GameState, Planet, PlanetId } from '../types'
import { cantPay, charge, creditPrice } from './money'

/** The colony's development level (0 for a colony never developed, and in saves from before it). */
export const developmentOf = (planet: Planet): number => planet.colony?.development ?? 0

/** Credits the next level costs (see creditPrice for an empire that pays in alloys). */
export const developmentCost = (level: number): number => DEVELOPMENT.baseCost * 2 ** level

export function validateDevelop(state: GameState, empireId: EmpireId, planetId: PlanetId): GameMessage | null {
  const planet = state.planets[planetId]
  if (!planet) return { key: 'error.notFound' }
  if (planet.colony?.owner !== empireId) return { key: 'error.notYourColony' }
  if (developmentOf(planet) >= DEVELOPMENT.maxLevel) return { key: 'error.fullyDeveloped' }
  if (isBesieged(state, planet)) return { key: 'error.colonyBesieged' }
  return cantPay(state.empires[empireId], creditPrice(state.empires[empireId], developmentCost(developmentOf(planet))))
}

/** Pays for the colony's next level, which counts at once. */
export function develop(state: GameState, empireId: EmpireId, planetId: PlanetId): GameState {
  const planet = state.planets[planetId]
  const level = developmentOf(planet)
  const s = charge(state, empireId, creditPrice(state.empires[empireId], developmentCost(level)))
  const paid = s.planets[planetId]
  const developed = withPlanet(s, { ...paid, colony: { ...paid.colony!, development: level + 1 } })
  return logEvent(developed, empireId, { key: 'log.colonyDeveloped', params: { planet: planetId, level: level + 1 } }, planet.systemId)
}
