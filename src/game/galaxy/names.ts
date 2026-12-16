import { NAME_ENDS, NAME_MIDDLE_CHANCE, NAME_MIDDLES, NAME_STARTS, SPECIES_NAMES } from '../data/names'
import type { SpeciesId } from '../data/species'
import type { Rng } from '../rng'

/** A random name from the syllable tables, e.g. "Velorax": a species' own, if given (empire names). */
export function generateName(rng: Rng, species?: SpeciesId): string {
  const table = species && species !== 'concord' ? SPECIES_NAMES[species] : { starts: NAME_STARTS, middles: NAME_MIDDLES, ends: NAME_ENDS }
  const middle = rng.chance(NAME_MIDDLE_CHANCE) ? rng.pick(table.middles) : ''
  return rng.pick(table.starts) + middle + rng.pick(table.ends)
}

/** `count` distinct names, none of them in `taken` (which is not modified). */
export function uniqueNames(rng: Rng, count: number, taken: ReadonlySet<string> = new Set()): string[] {
  const used = new Set(taken)
  const names: string[] = []
  while (names.length < count) {
    const name = generateName(rng)
    if (used.has(name)) continue
    used.add(name)
    names.push(name)
  }
  return names
}
