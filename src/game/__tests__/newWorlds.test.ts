import { describe, expect, it } from 'vitest'
import { NEW_WORLD_ODDS, PLANET_BONUS } from '../data/planets'
import { SPECIES, SPECIES_IDS } from '../data/species'
import { colonyReport, housingOf } from '../economy/economy'
import { PLANET_TYPES, type GameState, type NewWorldType, type Planet, type PlanetType } from '../types'
import { edit, homeworld, newGame, SEEDS } from './helpers'

const NEW_TYPES = Object.keys(NEW_WORLD_ODDS) as NewWorldType[]
const isNew = (type: PlanetType) => (NEW_TYPES as string[]).includes(type)

describe('new worlds in the galaxy', () => {
  it('only with the option: other games (missions, older saves, rule tests) keep the classic types', () => {
    for (const seed of SEEDS.slice(0, 10)) expect(Object.values(newGame({ seed }).planets).some((p) => isNew(p.type))).toBe(false)
  })

  it('leave the rest of the galaxy as it was: systems, lanes, homeworlds and every other planet', () => {
    for (const seed of SEEDS.slice(0, 10)) {
      const classic = newGame({ seed })
      const mixed = newGame({ seed, newWorlds: true })
      expect(mixed.systems).toEqual(classic.systems)
      expect(mixed.lanes).toEqual(classic.lanes)
      for (const planet of Object.values(mixed.planets)) {
        const before = classic.planets[planet.id]
        if (isNew(planet.type)) {
          // Only livable planets nobody holds become new worlds, at their size, with a surface of their own.
          expect(before.colony).toBeNull()
          expect(before.type).not.toBe('gas')
          expect(planet.size).toBe(before.size)
          expect(planet.surface).toHaveLength(before.surface.length)
        } else expect(planet).toEqual(before)
      }
    }
  })

  it('appear at about their odds, crystal worlds rarely', () => {
    const counts = Object.fromEntries(NEW_TYPES.map((type) => [type, 0])) as Record<NewWorldType, number>
    let livable = 0
    for (const seed of SEEDS) {
      const game = newGame({ seed, galaxySize: 'large', newWorlds: true })
      for (const planet of Object.values(game.planets)) {
        if (planet.type === 'gas' || planet.colony) continue
        livable++
        if (isNew(planet.type)) counts[planet.type as NewWorldType]++
      }
    }
    for (const type of NEW_TYPES) expect(counts[type] / livable).toBeCloseTo(NEW_WORLD_ODDS[type], 1)
    expect(counts.crystal).toBeLessThan(counts.volcanic)
  })

  it('every species has a habitability for every type, and toxic worlds suit only the Ashen Choir', () => {
    for (const id of SPECIES_IDS) for (const type of PLANET_TYPES) expect(typeof SPECIES[id].habitability[type]).toBe('number')
    const best = SPECIES_IDS.filter((id) => SPECIES[id].habitability.toxic >= 0.5)
    expect(best).toEqual(['choir'])
    expect(SPECIES.lithari.habitability.volcanic).toBeGreaterThan(SPECIES.concord.habitability.volcanic)
  })
})

describe('what a world gives its buildings', () => {
  /** The homeworld turned into a world of this type, keeping its surface and buildings. */
  const as = (type: PlanetType): { game: GameState; planet: Planet } => {
    const game = edit(newGame(), (d) => void (d.planets[homeworld(d).id].type = type))
    return { game, planet: homeworld(game) }
  }

  it('volcanic Mines and crystal Research Labs make more', () => {
    const base = as('terran')
    const volcanic = as('volcanic')
    const mines = base.planet.surface.filter((t) => t.building === 'mine').length
    expect(mines).toBeGreaterThan(0)
    // Same buildings, same workers; only the type differs (morale aside: it multiplies both alike).
    const ratio = colonyReport(volcanic.game, volcanic.planet).alloys / colonyReport(base.game, base.planet).alloys
    expect(ratio).toBeGreaterThan(1)

    const withLab = (type: PlanetType) => {
      const { game } = as(type)
      const lab = edit(game, (d) => {
        const p = homeworld(d)
        const free = p.surface.findIndex((t) => t.terrain !== 'rough' && !t.building)
        p.surface[free] = { ...p.surface[free], building: 'researchLab', builtAt: 0 }
      })
      return colonyReport(lab, homeworld(lab)).research
    }
    expect(withLab('crystal')).toBeGreaterThan(withLab('terran'))
  })

  it('verdant Habitat Domes house more', () => {
    const { game } = as('verdant')
    const empire = game.empires[game.playerId]
    const verdant = homeworld(game)
    const domes = verdant.surface.filter((t) => t.building === 'habitatDome').length
    expect(domes).toBeGreaterThan(0)
    /** What a planet's domes add to its housing (habitability aside). */
    const domeHousing = (planet: Planet) =>
      housingOf(planet, empire) - housingOf({ ...planet, surface: planet.surface.map((t) => (t.building === 'habitatDome' ? { ...t, building: null } : t)) }, empire)
    expect(domeHousing(verdant) - domeHousing({ ...verdant, type: 'terran' })).toBeCloseTo(domes * PLANET_BONUS.verdant!.amount)
  })
})
