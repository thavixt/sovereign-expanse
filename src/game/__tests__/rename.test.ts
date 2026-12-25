import { describe, expect, it } from 'vitest'
import { EMPIRE_NAME_MAX, PLANET_NAME_MAX, RENAME_COST } from '../data/empires'
import { ALLOYS_PER_CREDIT } from '../data/economy'
import { validateCommand } from '../commands'
import { renameCost } from '../rename'
import { syncMegaprojects } from '../megaprojects/megaprojects'
import type { Command, GameState } from '../types'
import { createMission } from '../campaign/campaign'
import { deserializeGame, serializeGame } from '../save'
import { edit, homeworld, newGame, run } from './helpers'

const rename = (s: GameState, name: string): Command => ({ type: 'renameEmpire', empireId: s.playerId, name })

describe('renaming the empire', () => {
  it('is refused in a campaign mission: its empire has the name its story gives it', () => {
    const s = edit(createMission('hatching', 'normal', { empire: 'The Brood', rival: 'The Warden' }), (d) => void (d.empires[d.playerId].credits = 10_000))
    expect(validateCommand(s, rename(s, 'Someone Else'))).toEqual({ key: 'error.locked' })
  })

  it('costs credits by population, at least the minimum', () => {
    const s = newGame()
    expect(renameCost(s, s.playerId)).toBe(Math.max(RENAME_COST.min, Math.round(RENAME_COST.perPopulation * homeworld(s).colony!.population)))
    const big = edit(s, (d) => void (d.planets[homeworld(d).id].colony!.population = 40))
    expect(renameCost(big, s.playerId)).toBe(40 * RENAME_COST.perPopulation)
  })

  it('takes the new name, without a title, and charges for it', () => {
    const s = edit(newGame(), (d) => void (d.empires[d.playerId].credits = 1000))
    const after = run(s, rename(s, '  Star League '))
    expect(after.empires[s.playerId]).toMatchObject({ name: 'Star League', title: null, credits: 1000 - renameCost(s, s.playerId) })
    expect(after.log.at(-1)!.message).toEqual({ key: 'log.empireRenamed', params: { name: 'Star League' } })
  })

  it('refuses empty, too long, unchanged and unaffordable names', () => {
    const s = edit(newGame(), (d) => void Object.assign(d.empires[d.playerId], { name: 'Old', title: null, credits: 1000 }))
    expect(validateCommand(s, rename(s, '   '))?.key).toBe('error.nameEmpty')
    expect(validateCommand(s, rename(s, 'x'.repeat(EMPIRE_NAME_MAX + 1)))?.key).toBe('error.nameTooLong')
    expect(validateCommand(s, rename(s, 'Old'))?.key).toBe('error.nameUnchanged')
    const poor = edit(s, (d) => void (d.empires[d.playerId].credits = 0))
    expect(validateCommand(poor, rename(s, 'New'))?.key).toBe('error.notEnoughCredits')
  })

  it('costs alloys with Cryptocurrency', () => {
    const s0 = edit(newGame({ megaprojects: true }), (d) => void Object.assign(d.empires[d.playerId], { credits: 0, alloys: 1000 }))
    const s = syncMegaprojects(
      s0,
      edit(s0, (d) => void d.megaprojects.push({ project: 'cryptocurrency', planetId: homeworld(d).id, progress: 0, startedAt: 0, finishedAt: 0, paid: { credits: 0, alloys: 0 } })),
    )
    const after = run(s, rename(s, 'Coin Realm'))
    expect(after.empires[s.playerId].alloys).toBe(1000 - Math.ceil(renameCost(s, s.playerId) * ALLOYS_PER_CREDIT))
  })
})

describe('naming a colony', () => {
  const named = (s: GameState, name: string): Command => ({ type: 'renamePlanet', empireId: s.playerId, planetId: homeworld(s).id, name })

  it('is free, for its owner only, and trimmed', () => {
    const s = newGame()
    const after = run(s, named(s, '  New Hope  '))
    expect(homeworld(after).name).toBe('New Hope')
    expect(after.empires[s.playerId].credits).toBe(s.empires[s.playerId].credits)
    const rival = s.empireOrder.find((id) => id !== s.playerId)!
    expect(validateCommand(s, { type: 'renamePlanet', empireId: rival, planetId: homeworld(s).id, name: 'Mine Now' })).toEqual({ key: 'error.notYourColony' })
  })

  it('works in campaign missions too', () => {
    const s = createMission('hatching', 'normal', { empire: 'The Brood', rival: 'The Warden' })
    expect(validateCommand(s, named(s, 'Nest'))).toBeNull()
  })

  it('refuses a name too long, or the one it has', () => {
    const s = newGame()
    expect(validateCommand(s, named(s, 'x'.repeat(PLANET_NAME_MAX + 1)))).toEqual({ key: 'error.nameTooLong', params: { count: PLANET_NAME_MAX } })
    const after = run(s, named(s, 'New Hope'))
    expect(validateCommand(after, named(after, 'New Hope'))).toEqual({ key: 'error.nameUnchanged' })
    // Without a name of its own, an empty one changes nothing.
    expect(validateCommand(s, named(s, '  '))).toEqual({ key: 'error.nameUnchanged' })
  })

  it('an empty name gives it back its system’s name; the name stays with the planet when it changes hands', () => {
    const s = run(newGame(), { type: 'renamePlanet', empireId: newGame().playerId, planetId: homeworld(newGame()).id, name: 'New Hope' })
    const back = run(s, named(s, ''))
    expect('name' in homeworld(back)).toBe(false)
    const rival = s.empireOrder.find((id) => id !== s.playerId)!
    const taken = edit(s, (d) => void (d.planets[homeworld(s).id].colony!.owner = rival))
    expect(taken.planets[homeworld(s).id].name).toBe('New Hope')
  })

  it('survives a save', () => {
    const s = run(newGame(), named(newGame(), 'New Hope'))
    expect(deserializeGame(serializeGame(s))!.planets[homeworld(s).id].name).toBe('New Hope')
    const bad = serializeGame(s).replace('"name":"New Hope"', `"name":"${'x'.repeat(PLANET_NAME_MAX + 1)}"`)
    expect(deserializeGame(bad)).toBeNull()
  })
})
