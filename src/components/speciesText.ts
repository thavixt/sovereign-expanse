// Words and numbers for a species, shared by the species card and anything else describing one.
import { useTranslation } from 'react-i18next'
import { MIN_GROWTH } from '../game/data/economy'
import { TROOPS_PER_TRANSPORT } from '../game/data/combat'
import { SPECIES, type SpeciesId } from '../game/data/species'
import { PLANET_TYPES } from '../game/types'
import type { TFunction } from 'i18next'
import { SPECIES_ICON } from './icons'

/** A species' name with its symbol before it, for showing (aria labels take the plain name). */
export const speciesLabel = (t: TFunction, species: SpeciesId): string => `${SPECIES_ICON[species]} ${t(`species.name.${species}`)}`

/** A multiplier as the percentage it adds or takes away (1.25 → 25). */
const percent = (multiplier: number | undefined) => Math.round(Math.abs((multiplier ?? 1) - 1) * 100)

/** Every number a species' trait texts may use, from the data. */
export function traitParams(species: SpeciesId) {
  const { trait, habitability } = SPECIES[species]
  return {
    // Its best habitability (the same everywhere for the Ashen Choir).
    habitability: Math.round(Math.max(...PLANET_TYPES.map((type) => habitability[type])) * 100),
    hub: trait.tradeHubBonus ?? 0,
    trade: percent(trait.tradeIncome),
    attitude: trait.attitude ?? 0,
    growth: percent(trait.growth),
    slowGrowth: percent(trait.growth),
    troops: trait.troopsPerTransport ?? TROOPS_PER_TRANSPORT,
    spies: Math.round((trait.spyGrowth ?? 1) * 100),
    mines: percent(trait.mineOutput),
    hull: percent(trait.hull),
    defense: percent(trait.defense),
    slow: percent(trait.speed),
    research: percent(trait.researchOutput),
    sensors: trait.sensorBonus ?? 0,
    floor: trait.moraleFloor ?? 0,
    minGrowth: trait.assembly ?? MIN_GROWTH,
    dome: trait.domePeople ?? 0,
    warMorale: Math.abs(trait.warMorale ?? 0),
  }
}

/** The planet types a species does best on, in words. */
export function useThrives(species: SpeciesId): string {
  const { t } = useTranslation()
  const table = SPECIES[species].habitability
  const livable = PLANET_TYPES.filter((type) => table[type] > 0)
  const best = Math.max(...livable.map((type) => table[type]))
  if (livable.every((type) => table[type] === best)) return t('species.everywhere', { value: Math.round(best * 100) })
  const types = livable
    .filter((type) => table[type] >= 0.8)
    .sort((a, b) => table[b] - table[a])
    .map((type) => t(`planetType.${type}`))
  return t('species.thrives', { types: types.join(', ') })
}
