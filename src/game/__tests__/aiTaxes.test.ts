import { describe, expect, it } from 'vitest'
import { contextFor } from '../ai/context'
import { planTaxes } from '../ai/economy'
import { AI_TAXES } from '../data/ai'
import { taxRateOf } from '../economy/taxes'
import type { EmpireId, GameState, TaxRate } from '../types'
import { edit, homeworld, newGame } from './helpers'

const rival = (s: GameState): EmpireId => s.empireOrder.find((id) => id !== s.playerId)!

/** The rival's homeworld's rate after one planTaxes, with these credits and this rate (and unrest) before. */
function planned(credits: number, rate: TaxRate = 'normal', change: (d: GameState, id: EmpireId) => void = () => {}): TaxRate {
  const s = edit(newGame(), (d) => {
    const id = rival(d)
    d.empires[id].credits = credits
    d.planets[homeworld(d, id).id].colony!.taxRate = rate
    change(d, id)
  })
  const after = planTaxes(contextFor(s, rival(s)))
  return taxRateOf(homeworld(after, rival(s)))
}

describe('the AI and tax rates', () => {
  it('holds festivals when rich, and keeps them until well below', () => {
    expect(planned(AI_TAXES.festivalsOn + 1000)).toBe('festivals')
    expect(planned(AI_TAXES.festivalsOn - 1000)).toBe('normal')
    expect(planned((AI_TAXES.festivalsOn + AI_TAXES.festivalsOff) / 2, 'festivals')).toBe('festivals')
    expect(planned(AI_TAXES.festivalsOff - 500, 'festivals')).toBe('normal')
  })

  it('calms a colony in unrest with festivals while it can pay', () => {
    const unrest = (d: GameState, id: EmpireId) => void (d.planets[homeworld(d, id).id].colony!.unrest = 20)
    expect(planned(500, 'normal', unrest)).toBe('festivals')
    expect(planned(50, 'normal', unrest)).toBe('low')
  })

  it('raises taxes when broke and losing money, and keeps them until it has some', () => {
    const losing = (d: GameState, id: EmpireId) => {
      // Ships to pay for: the day's credits go negative.
      const fleet = Object.values(d.fleets).find((f) => f.owner === id)!
      fleet.ships = Array.from({ length: 80 }, (_, i) => ({ ...fleet.ships[0], id: `${fleet.ships[0].id}-${i}` as never }))
    }
    expect(planned(AI_TAXES.highBelow - 50, 'normal', losing)).toBe('high')
    expect(planned(AI_TAXES.highBelow - 50)).toBe('normal')
    expect(planned((AI_TAXES.highBelow + AI_TAXES.highUntil) / 2, 'high')).toBe('high')
    expect(planned(AI_TAXES.highUntil + 100, 'high')).toBe('normal')
  })
})
