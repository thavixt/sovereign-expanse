// Tax rates: each colony's tax, from festivals (no tax, paid celebrations, content people) to harsh (twice the tax,
// angry people). Morale follows (in moraleOf), and with it output and unrest. Festivals are where a long game's
// treasury can go: they cost credits a person a day on top of the tax not levied. Numbers in TAX_RATES.
import { TAX_RATES } from '../data/economy'
import { coloniesOf, logEvent, withPlanet } from '../state'
import type { EmpireId, GameState, Planet, TaxRate } from '../types'

/** The colony's tax rate (normal for a colony never set, and in saves from before it). */
export const taxRateOf = (planet: Planet): TaxRate => planet.colony?.taxRate ?? 'normal'

/** Sets a colony's tax rate (validated in commands.ts: its owner's own colony). */
export function setTaxRate(state: GameState, planet: Planet, rate: TaxRate): GameState {
  return withPlanet(state, { ...planet, colony: { ...planet.colony!, taxRate: rate } })
}

/** An empire out of credits ends its festivals (and is told), rather than switching off buildings to pay for them. */
export function endFestivals(state: GameState, empireId: EmpireId): GameState {
  const festive = coloniesOf(state, empireId).filter((p) => TAX_RATES[taxRateOf(p)].cost > 0)
  if (festive.length === 0) return state
  const s = festive.reduce((acc, planet) => setTaxRate(acc, planet, 'normal'), state)
  return logEvent(s, empireId, { key: 'log.festivalsEnded', params: { count: festive.length } })
}
