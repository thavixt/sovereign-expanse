import { describe, expect, it } from 'vitest'
import { ATOMIC_BOMBS } from '../data/ships'
import { RICH_START, START_ALLOYS, START_CREDITS } from '../data/empires'
import { TECHS } from '../data/techs'
import { validateCommand } from '../commands'
import { deserializeGame, serializeGame } from '../save'
import type { TechId } from '../types'
import { newGame } from './helpers'

const ALL = Object.keys(TECHS) as TechId[]

describe('starting with all research done (a dev option)', () => {
  it('is off unless asked for', () => {
    const s = newGame({ species: 'lithari' })
    expect(s.empires[s.playerId].techs).toEqual([])
  })

  it('gives the player every tech it could research: the tree, its upgrades and its own species’ pair, not another’s', () => {
    const s = newGame({ species: 'lithari', allResearch: true })
    const player = s.empires[s.playerId]
    // Repeatables are never done, so they aren't given.
    const expected = ALL.filter((id) => !TECHS[id].repeatable && (!TECHS[id].species || TECHS[id].species === 'lithari'))
    expect([...player.techs].sort()).toEqual([...expected].sort())
    expect(player.techs.some((id) => TECHS[id].species && TECHS[id].species !== 'lithari')).toBe(false)
    // As if the Atomic Bomb research had been finished.
    expect(player.atomicBombs).toBe(ATOMIC_BOMBS)
    expect(player.researching).toBeNull()
    // Nothing left to research.
    for (const id of expected) expect(validateCommand(s, { type: 'setResearch', empireId: s.playerId, tech: id })).not.toBeNull()
  })

  it('leaves the rivals as usual, and survives a save', () => {
    const s = newGame({ species: 'lithari', allResearch: true })
    for (const id of s.empireOrder.filter((e) => e !== s.playerId)) expect(s.empires[id].techs).toEqual([])
    expect(deserializeGame(serializeGame(s))!.empires[s.playerId].techs).toEqual(s.empires[s.playerId].techs)
  })
})

describe('starting rich (a dev option)', () => {
  it('gives every human empire RICH_START credits and alloys, and nobody else', () => {
    const plain = newGame()
    expect(plain.empires[plain.playerId].credits).toBe(START_CREDITS)
    const s = newGame({ richStart: true })
    expect(s.empires[s.playerId]).toMatchObject({ credits: RICH_START.credits, alloys: RICH_START.alloys })
    for (const id of s.empireOrder.filter((e) => e !== s.playerId)) expect(s.empires[id]).toMatchObject({ credits: START_CREDITS, alloys: START_ALLOYS })
  })
})
