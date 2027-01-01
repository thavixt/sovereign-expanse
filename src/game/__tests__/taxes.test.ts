import { describe, expect, it } from 'vitest'
import { validateCommand } from '../commands'
import { TAX_PER_POP, TAX_RATES } from '../data/economy'
import { colonyReport, dailyEconomy, empireReport } from '../economy/economy'
import { taxRateOf } from '../economy/taxes'
import { secede } from '../events/unrest'
import { deserializeGame, serializeGame } from '../save'
import type { Command, GameState, TaxRate } from '../types'
import { edit, homeworld, newGame, run } from './helpers'

const setTax = (s: GameState, rate: TaxRate): Command => ({ type: 'setTaxRate', empireId: s.playerId, planetId: homeworld(s).id, rate })
const taxed = (rate: TaxRate) => {
  const s = newGame()
  return run(s, setTax(s, rate))
}

describe('tax rates', () => {
  it('starts at normal: the plain tax, no morale factor', () => {
    const s = newGame()
    const report = colonyReport(s, homeworld(s))
    expect(taxRateOf(homeworld(s))).toBe('normal')
    expect(report.tax).toBeCloseTo(homeworld(s).colony!.population * TAX_PER_POP)
    expect(report.festivals).toBe(0)
  })

  it('harsh taxes double the tax and cost morale', () => {
    const s = taxed('harsh')
    const plain = newGame()
    const before = colonyReport(plain, homeworld(plain))
    const report = colonyReport(s, homeworld(s))
    expect(taxRateOf(homeworld(s))).toBe('harsh')
    expect(report.tax).toBeCloseTo(homeworld(s).colony!.population * TAX_PER_POP * TAX_RATES.harsh.tax)
    expect(report.moraleFactors).toContainEqual({ reason: 'harshTaxes', points: TAX_RATES.harsh.morale })
    expect(report.morale).toBe(before.morale + TAX_RATES.harsh.morale)
  })

  it('festivals levy nothing, cost credits a person, and raise morale', () => {
    const plain = newGame()
    const s = taxed('festivals')
    const population = homeworld(s).colony!.population
    const report = colonyReport(s, homeworld(s))
    expect(report.tax).toBe(0)
    expect(report.festivals).toBeCloseTo(population * TAX_RATES.festivals.cost)
    expect(report.moraleFactors).toContainEqual({ reason: 'festivals', points: TAX_RATES.festivals.morale })
    const lost = colonyReport(plain, homeworld(plain)).tax + report.festivals
    expect(empireReport(s, s.playerId).festivals).toBeCloseTo(report.festivals)
    // Morale also raises the buildings' output a little, so the day's credits fall by at most what is lost.
    expect(empireReport(s, s.playerId).credits).toBeLessThan(empireReport(plain, s.playerId).credits)
    expect(empireReport(s, s.playerId).credits).toBeGreaterThan(empireReport(plain, s.playerId).credits - lost - 1e-9)
  })

  it('is set only on its own colonies', () => {
    const s = newGame()
    const rival = s.empireOrder[1]
    expect(validateCommand(s, { type: 'setTaxRate', empireId: rival, planetId: homeworld(s).id, rate: 'high' })?.key).toBe('error.notYourColony')
    expect(validateCommand(s, setTax(s, 'high'))).toBeNull()
  })

  it('ends festivals when the empire is out of credits, before idling buildings', () => {
    const s = edit(taxed('festivals'), (d) => void (d.empires[d.playerId].credits = -10))
    const after = dailyEconomy(s)
    expect(taxRateOf(homeworld(after))).toBe('normal')
    expect(after.log.some((e) => e.empireId === s.playerId && e.message.key === 'log.festivalsEnded')).toBe(true)
  })

  it('goes back to normal when the colony changes hands', () => {
    const s = edit(newGame(), (d) => void (d.planets[homeworld(d, d.empireOrder[1]).id].colony!.taxRate = 'harsh'))
    const planet = homeworld(s, s.empireOrder[1])
    const after = secede(s, planet, s.playerId)
    expect(taxRateOf(after.planets[planet.id])).toBe('normal')
  })

  it('survives a save; a save without it loads at normal, a bad one is refused', () => {
    const s = taxed('high')
    expect(taxRateOf(homeworld(deserializeGame(serializeGame(s))!))).toBe('high')
    expect(taxRateOf(homeworld(deserializeGame(serializeGame(newGame()))!))).toBe('normal')
    const bad = edit(s, (d) => void (d.planets[homeworld(d).id].colony!.taxRate = 'bogus' as TaxRate))
    expect(deserializeGame(serializeGame(bad))).toBeNull()
  })
})
