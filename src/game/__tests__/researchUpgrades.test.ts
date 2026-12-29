// Research upgrades (docs/RESEARCH.md): higher tiers of base techs, and a repeatable per branch.
import { describe, expect, it } from 'vitest'
import { EARLY_UPGRADES, REPEAT_COST_GROWTH, REPEATABLE_EFFECTS, REPEATABLE_TECHS, TECH_EFFECTS, TECH_LEVEL_EFFECTS, TECH_TREE, TECH_UPGRADES, TECHS, type UpgradeBranch } from '../data/techs'
import { colonyReport, housingOf } from '../economy/economy'
import { maxHull, modifiersOf, repeatLevel, shipAttack, techLevel } from '../economy/modifiers'
import { addResearch, researchPath, researchPrice, techCost } from '../economy/research'
import { stealableTechs } from '../espionage/missions'
import { validateCommand } from '../commands'
import { planResearch } from '../ai/economy'
import { contextFor } from '../ai/context'
import { deserializeGame, serializeGame } from '../save'
import type { FleetId, GameState, ShipId, TechId } from '../types'
import { edit, homeworld, newGame, playerFleets, run } from './helpers'

const player = (s: GameState) => s.empires[s.playerId]

/** The player knows `techs`, has repeatable levels `levels`, and plenty to pay with (test setup). */
const withTechs = (s: GameState, techs: TechId[], levels: Partial<Record<TechId, number>> = {}) =>
  edit(s, (d) => {
    const e = d.empires[d.playerId]
    e.techs = techs
    e.techLevels = levels
    e.credits = 1_000_000
    e.alloys = 1_000_000
  })

/** Every base tech of a branch. */
const branch = (b: UpgradeBranch) => [...TECH_TREE[b]]
const choose = (s: GameState, tech: TechId | null) => run(s, { type: 'setResearch', empireId: s.playerId, tech })
/** Finishes the current project at once. */
const finish = (s: GameState) => addResearch(s, s.playerId, 1e9)

describe('the upgrades and repeatables in the tree', () => {
  it('each upgrade needs the tier before it and its branch’s last base tech (but an early one only its tier before)', () => {
    for (const [b, ids] of Object.entries(TECH_TREE)) {
      const last = ids[ids.length - 1]
      for (const base of ids) {
        ;(TECH_UPGRADES[base] ?? []).forEach(({ id, cost }, i, upgrades) => {
          expect(TECHS[id]).toMatchObject({ branch: b, cost, base, level: i + 2, requires: i === 0 ? base : upgrades[i - 1].id })
          expect(TECHS[id].alsoRequires).toBe(EARLY_UPGRADES.includes(base) ? undefined : last)
        })
      }
    }
  })

  it('each branch but the superweapons ends with a repeatable that needs its last base tech', () => {
    for (const [b, { id, cost }] of Object.entries(REPEATABLE_TECHS)) {
      const ids = TECH_TREE[b as UpgradeBranch]
      expect(TECHS[id]).toMatchObject({ branch: b, cost, repeatable: true, requires: ids[ids.length - 1] })
    }
  })

  it('has an effect for every level of every upgraded tech', () => {
    const lengths: Record<string, TechId> = {
      mineBonus: 'efficientMining',
      tradeBonus: 'orbitalTrade',
      domeBonus: 'arcologyDesign',
      attackMultiplier: 'targetingComputers',
      defenseMultiplier: 'planetaryShields',
      fieldRepairRate: 'fieldRepairs',
      shipUpkeepMultiplier: 'fleetLogistics',
      speedMultiplier: 'improvedDrives',
      sensorBonus: 'longRangeSensors',
      terraformedTypes: 'xenoterraforming',
    }
    for (const [effect, base] of Object.entries(lengths)) {
      expect(TECH_LEVEL_EFFECTS[effect as keyof typeof TECH_LEVEL_EFFECTS]).toHaveLength(1 + TECH_UPGRADES[base]!.length)
    }
  })
})

describe('researching upgrades', () => {
  it('is locked until the branch is done, naming what is missing', () => {
    const s = withTechs(newGame(), ['efficientMining'])
    expect(validateCommand(s, { type: 'setResearch', empireId: s.playerId, tech: 'efficientMining2' })).toMatchObject({ key: 'error.techLocked', params: { tech: 'automatedLabs' } })
    const done = withTechs(s, branch('economy'))
    expect(player(choose(done, 'efficientMining2')).researching).toBe('efficientMining2')
    // III needs II.
    expect(validateCommand(done, { type: 'setResearch', empireId: s.playerId, tech: 'efficientMining3' })).toMatchObject({ params: { tech: 'efficientMining2' } })
  })

  it('queues both chains first: the base tech and the rest of its branch', () => {
    const s = newGame()
    expect(researchPath(player(s), 'orbitalTrade3')).toEqual(['efficientMining', 'orbitalTrade', 'arcologyDesign', 'automatedLabs', 'orbitalTrade2', 'orbitalTrade3'])
    const queued = run(withTechs(s, []), { type: 'queueResearch', empireId: s.playerId, tech: 'efficientMining2' })
    expect(player(queued).researching).toBe('efficientMining')
    expect(player(queued).researchQueue).toEqual(['orbitalTrade', 'arcologyDesign', 'automatedLabs', 'efficientMining2'])
  })

  it('finishes into Empire.techs, raising the tech’s level', () => {
    let s = withTechs(newGame(), branch('economy'))
    expect(techLevel(player(s), 'efficientMining')).toBe(1)
    s = finish(choose(s, 'efficientMining2'))
    expect(player(s).techs).toContain('efficientMining2')
    expect(techLevel(player(s), 'efficientMining')).toBe(2)
    expect(techLevel(player(s), 'arcologyDesign')).toBe(1)
    expect(techLevel(player(s), 'hardenedHulls')).toBe(0)
  })
})

describe('upgrade effects', () => {
  const mods = (techs: TechId[]) => modifiersOf({ techs })

  it('add up level by level', () => {
    expect(mods(['efficientMining']).mineBonus).toBe(TECH_EFFECTS.mineBonus)
    expect(mods(['efficientMining', 'efficientMining2']).mineBonus).toBe(1)
    expect(mods(['efficientMining', 'efficientMining2', 'efficientMining3']).mineBonus).toBe(1.5)
    expect(mods(['orbitalTrade', 'orbitalTrade2', 'orbitalTrade3']).tradeBonus).toBe(3)
    expect(mods(['arcologyDesign', 'arcologyDesign2']).domeBonus).toBe(4)
    expect(mods(['fieldRepairs', 'fieldRepairs2']).fieldRepairRate).toBe(0.08)
    expect(mods(['fleetLogistics', 'fleetLogistics2', 'fleetLogistics3']).shipUpkeepMultiplier).toBe(0.55)
    expect(mods(['improvedDrives', 'improvedDrives2']).speedMultiplier).toBe(1.35)
    expect(mods(['longRangeSensors', 'longRangeSensors2']).sensorBonus).toBe(2)
    expect(mods(['planetaryShields', 'planetaryShields2', 'planetaryShields3']).defenseMultiplier).toBe(2)
  })

  it('Targeting Computers’ levels replace its bonus, and Plasma Weapons still multiplies on top', () => {
    expect(mods(['targetingComputers', 'targetingComputers2']).attackMultiplier).toBeCloseTo(1.3)
    expect(mods(['targetingComputers', 'targetingComputers2', 'targetingComputers3', 'plasmaWeapons']).attackMultiplier).toBeCloseTo(1.4 * TECH_EFFECTS.plasmaMultiplier)
  })

  it('Xenoterraforming’s levels add planet types', () => {
    const bonus = (techs: TechId[]) => (['barren', 'ice', 'desert', 'toxic', 'volcanic', 'crystal'] as const).map((t) => mods(techs).habitabilityBonus(t))
    const b = TECH_EFFECTS.habitabilityBonus
    expect(bonus(['xenoterraforming'])).toEqual([b, b, 0, 0, 0, 0])
    expect(bonus(['xenoterraforming', 'xenoterraforming2'])).toEqual([b, b, b, b, 0, 0])
    expect(bonus(['xenoterraforming', 'xenoterraforming2', 'xenoterraforming3'])).toEqual([b, b, b, b, b, b])
  })
})

describe('repeatables', () => {
  const economy = () => withTechs(newGame(), branch('economy'))

  it('cost more at every level, and so does their price', () => {
    const s = economy()
    const base = TECHS.industrialOptimisation.cost
    expect(techCost(player(s), 'industrialOptimisation')).toBe(base)
    const third = withTechs(s, branch('economy'), { industrialOptimisation: 2 })
    expect(techCost(player(third), 'industrialOptimisation')).toBe(Math.round((base * REPEAT_COST_GROWTH ** 2) / 10) * 10)
    expect(researchPrice(player(third), 'industrialOptimisation').credits).toBeGreaterThan(researchPrice(player(s), 'industrialOptimisation').credits)
  })

  it('gain a level when finished, never join the techs, and go on to the next level', () => {
    let s = finish(choose(economy(), 'industrialOptimisation'))
    expect(repeatLevel(player(s), 'industrialOptimisation')).toBe(1)
    expect(player(s).techs).not.toContain('industrialOptimisation')
    expect(player(s).researching).toBe('industrialOptimisation')
    expect(player(s).researchProgress.industrialOptimisation).toBe(0)
    expect(s.log.at(-1)?.message).toEqual({ key: 'log.techLevelResearched', params: { tech: 'industrialOptimisation', level: 1 } })
    s = finish(s)
    expect(repeatLevel(player(s), 'industrialOptimisation')).toBe(2)
    expect(deserializeGame(serializeGame(s))).toEqual(s)
  })

  it('give way to a queued tech', () => {
    let s = withTechs(newGame(), [...branch('economy'), 'hardenedHulls'])
    s = choose(s, 'industrialOptimisation')
    s = run(s, { type: 'queueResearch', empireId: s.playerId, tech: 'targetingComputers' })
    s = finish(s)
    expect(player(s).researching).toBe('targetingComputers')
  })

  it('stop when chosen to', () => {
    let s = choose(choose(economy(), 'industrialOptimisation'), null)
    s = finish(s)
    expect(repeatLevel(player(s), 'industrialOptimisation')).toBe(0)
    expect(player(s).researching).toBeNull()
  })

  it('Industrial Optimisation raises every building’s output', () => {
    const s = economy()
    const more = withTechs(s, branch('economy'), { industrialOptimisation: 5 })
    const before = colonyReport(s, homeworld(s))
    const after = colonyReport(more, homeworld(more))
    const gain = 1 + REPEATABLE_EFFECTS.output * 5
    expect(after.alloys).toBeCloseTo(before.alloys * gain)
    expect(after.credits).toBeCloseTo(before.credits * gain)
  })

  it('Weapon Calibration raises attack, and Genetic Adaptation the population cap', () => {
    expect(modifiersOf({ techs: [], techLevels: { weaponCalibration: 4 } }).attackMultiplier).toBeCloseTo(1 + REPEATABLE_EFFECTS.attack * 4)
    const s = newGame()
    const more = withTechs(s, [], { geneticAdaptation: 3 })
    expect(housingOf(homeworld(more), player(more))).toBeCloseTo(housingOf(homeworld(s), player(s)) * (1 + REPEATABLE_EFFECTS.housing * 3))
  })

  it('Hull Refinement strengthens the ships already built, level by level', () => {
    let s = withTechs(newGame(), branch('shipbuilding').concat('hardenedHulls'), { hullRefinement: 2 })
    const ship = () => playerFleets(s)[0].ships[0]
    const before = ship().hull
    s = finish(choose(s, 'hullRefinement'))
    expect(ship().hull).toBeCloseTo((before * (1 + REPEATABLE_EFFECTS.hull * 3)) / (1 + REPEATABLE_EFFECTS.hull * 2))
    expect(maxHull(ship().type, player(s)) / maxHull(ship().type, { techs: player(s).techs })).toBeCloseTo(1 + REPEATABLE_EFFECTS.hull * 3)
  })

  it('are never stolen; upgrades can be', () => {
    const s = withTechs(newGame(), branch('economy'))
    const target = { ...player(s), techs: [...branch('economy'), 'efficientMining2' as TechId], techLevels: { industrialOptimisation: 3 } }
    expect(stealableTechs(player(s), target)).toEqual(['efficientMining2'])
  })
})

describe('the AI and research upgrades', () => {
  /** An AI empire knowing `techs`, with labs and money (test setup). */
  const aiWith = (techs: TechId[], researching: TechId | null = null) => {
    const s = newGame()
    const id = s.empireOrder.find((e) => e !== s.playerId)!
    return {
      id,
      s: edit(s, (d) => {
        const e = d.empires[id]
        Object.assign(e, { techs, researching, credits: 1_000_000, alloys: 1_000_000 })
        if (researching) e.researchProgress = { [researching]: 0 }
        const home = homeworld(d, id)
        home.surface.filter((t) => t.terrain === 'plain' && !t.building).slice(0, 2).forEach((t) => (t.building = 'researchLab'))
        home.colony!.population = 10
      }),
    }
  }
  const everything = (Object.keys(TECHS) as TechId[]).filter((t) => !TECHS[t].repeatable && !TECHS[t].species && TECHS[t].branch !== 'superweapons')

  it('picks the cheapest repeatable once its order is done', () => {
    const { s, id } = aiWith(everything)
    expect(planResearch(contextFor(s, id)).empires[id].researching).toBe('industrialOptimisation')
  })

  it('leaves a repeatable for a tech of its order that has opened', () => {
    const { s, id } = aiWith(everything.filter((t) => t !== 'efficientMining3'), 'weaponCalibration')
    expect(planResearch(contextFor(s, id)).empires[id].researching).toBe('efficientMining3')
  })
})

describe('Orbital Platforms II and III', () => {
  it('open right after Orbital Platforms, without finishing the Shipbuilding branch', () => {
    const s = withTechs(newGame(), ['hardenedHulls', 'destroyerDesign', 'cruiserDesign', 'orbitalPlatforms'])
    expect(validateCommand(s, { type: 'setResearch', empireId: s.playerId, tech: 'orbitalPlatforms2' })).toBeNull()
    expect(researchPath(player(s), 'orbitalPlatforms3')).toEqual(['orbitalPlatforms2', 'orbitalPlatforms3'])
  })

  it('make space bases tougher and hit harder, and no other ship', () => {
    const base = ['hardenedHulls', 'destroyerDesign', 'cruiserDesign', 'orbitalPlatforms'] as TechId[]
    const e = (techs: TechId[]) => ({ techs })
    for (const [level, techs] of [[1, base], [2, [...base, 'orbitalPlatforms2']], [3, [...base, 'orbitalPlatforms2', 'orbitalPlatforms3']]] as const) {
      const m = TECH_LEVEL_EFFECTS.baseMultiplier[level - 1]
      expect(maxHull('spaceBase', e([...techs]))).toBeCloseTo(maxHull('spaceBase', e(base)) * m)
      expect(shipAttack('spaceBase', e([...techs]))).toBeCloseTo(shipAttack('spaceBase', e(base)) * m)
      expect(maxHull('battleship', e([...techs]))).toBe(maxHull('battleship', e(base)))
    }
  })

  it('strengthen the bases already built, not other ships', () => {
    let s = withTechs(newGame(), ['hardenedHulls', 'destroyerDesign', 'cruiserDesign', 'orbitalPlatforms'])
    const home = homeworld(s)
    s = edit(s, (d) => {
      const add = (id: string, type: 'spaceBase' | 'frigate', hull: number) =>
        (d.fleets[id as FleetId] = { id: id as FleetId, owner: d.playerId, systemId: home.systemId, path: [], progress: 0, ships: [{ id: `${id}-1` as ShipId, type, hull }] })
      d.fleets = {}
      add('fb', 'spaceBase', 100)
      add('ff', 'frigate', 30)
    })
    s = finish(choose(s, 'orbitalPlatforms2'))
    expect(playerFleets(s).find((f) => f.id === 'fb')!.ships[0].hull).toBeCloseTo(125)
    s = finish(choose(s, 'orbitalPlatforms3'))
    expect(playerFleets(s).find((f) => f.id === 'fb')!.ships[0].hull).toBeCloseTo(150)
    expect(playerFleets(s).find((f) => f.id === 'ff')!.ships[0].hull).toBe(30)
  })
})
