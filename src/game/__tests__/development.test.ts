import { describe, expect, it } from 'vitest'
import { validateCommand } from '../commands'
import { DEVELOPMENT } from '../data/economy'
import { colonyReport } from '../economy/economy'
import { maxDefense } from '../combat/combat'
import { developmentCost, developmentOf } from '../economy/development'
import { deserializeGame, serializeGame } from '../save'
import type { Command, GameState } from '../types'
import { edit, homeworld, newGame, run } from './helpers'

const develop = (s: GameState): Command => ({ type: 'develop', empireId: s.playerId, planetId: homeworld(s).id })
const rich = () => edit(newGame(), (d) => void (d.empires[d.playerId].credits = 100_000))

describe('developing a colony', () => {
  it('costs twice as much each level', () => {
    expect([0, 1, 2, 3, 4].map(developmentCost)).toEqual([500, 1000, 2000, 4000, 8000])
  })

  it('charges for the next level and logs it', () => {
    const s = rich()
    const after = run(s, develop(s))
    expect(developmentOf(homeworld(after))).toBe(1)
    expect(after.empires[s.playerId].credits).toBe(100_000 - DEVELOPMENT.baseCost)
    expect(after.log.at(-1)!.message).toEqual({ key: 'log.colonyDeveloped', params: { planet: homeworld(s).id, level: 1 } })
  })

  it('raises morale and maximum defense with every level', () => {
    let s = rich()
    const before = colonyReport(s, homeworld(s))
    const defense = maxDefense(s, homeworld(s))
    for (let i = 0; i < DEVELOPMENT.maxLevel; i++) s = run(s, develop(s))
    const after = colonyReport(s, homeworld(s))
    expect(after.morale).toBe(Math.min(100, before.morale + DEVELOPMENT.maxLevel * DEVELOPMENT.moralePerLevel))
    expect(after.moraleFactors).toContainEqual({ reason: 'developed', points: DEVELOPMENT.maxLevel * DEVELOPMENT.moralePerLevel })
    expect(maxDefense(s, homeworld(s))).toBe(defense + DEVELOPMENT.maxLevel * DEVELOPMENT.defensePerLevel)
  })

  it('stops at the top level, and needs the credits and the colony', () => {
    let s = rich()
    for (let i = 0; i < DEVELOPMENT.maxLevel; i++) s = run(s, develop(s))
    expect(validateCommand(s, develop(s))?.key).toBe('error.fullyDeveloped')
    const poor = edit(newGame(), (d) => void (d.empires[d.playerId].credits = 100))
    expect(validateCommand(poor, develop(poor))?.key).toBe('error.notEnoughCredits')
    const rival = poor.empireOrder[1]
    expect(validateCommand(poor, { type: 'develop', empireId: rival, planetId: homeworld(poor).id })?.key).toBe('error.notYourColony')
  })

  it('survives a save, and a save from before it loads at level 0', () => {
    const s = rich()
    const after = run(s, develop(s))
    expect(developmentOf(homeworld(deserializeGame(serializeGame(after))!))).toBe(1)
    expect(developmentOf(homeworld(deserializeGame(serializeGame(s))!))).toBe(0)
  })
})
