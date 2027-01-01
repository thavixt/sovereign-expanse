import type { TFunction } from 'i18next'
import { TAX_PER_POP, TAX_RATES } from '../game/data/economy'
import type { TaxRate } from '../game/types'

/** What a tax rate does, in a line: the tax and morale, and for festivals their cost at a colony of this population. */
export function taxRateHint(t: TFunction, rate: TaxRate, population: number): string {
  const { tax, cost, morale } = TAX_RATES[rate]
  return t(`tax.hint.${rate}`, {
    tax: Math.round(population * TAX_PER_POP * tax * 10) / 10,
    cost: Math.round(population * cost * 10) / 10,
    morale: morale > 0 ? `+${morale}` : `${morale}`,
  })
}
