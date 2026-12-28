// Upgrades in the research panel (docs/RESEARCH.md): the tree keeps one node per base tech, standing for
// whichever of its levels comes next.
import { TECH_UPGRADES, TECHS } from '../../game/data/techs'
import { hasTech } from '../../game/economy/modifiers'
import type { Empire, TechId } from '../../game/types'

/** A base tech and its upgrades, in order (just the tech, for one without upgrades). */
export const levelsOf = (tech: TechId): TechId[] => [tech, ...(TECH_UPGRADES[tech] ?? []).map((u) => u.id)]

/** The base tech an upgrade belongs to (a tech is its own base). */
export const baseOf = (tech: TechId): TechId => TECHS[tech].base ?? tech

/** The level of a base tech its node shows: the first one not researched, else the last. */
export const shownLevel = (empire: Pick<Empire, 'techs'>, base: TechId): TechId => levelsOf(base).find((t) => !hasTech(empire, t)) ?? levelsOf(base).at(-1)!

/** For a tech with upgrades: how many of its levels the empire has, of how many. Null for one without. */
export function levelsReached(empire: Pick<Empire, 'techs'>, tech: TechId): { done: number; max: number } | null {
  const levels = levelsOf(baseOf(tech))
  return levels.length > 1 ? { done: levels.filter((t) => hasTech(empire, t)).length, max: levels.length } : null
}
