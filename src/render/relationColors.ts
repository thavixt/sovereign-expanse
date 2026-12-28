// The map's two ways of colouring empires (the minimap's 🤝 button switches them): by owner, each empire in its own
// colour, or by relation, everyone in the colour of where they stand with the player: its own empire, allies, those at
// peace, those considering war on it, and enemies. Display only: nothing here is in the game state.
import { allied, atWar, relationOf } from '../game/diplomacy/relations'
import type { EmpireId, GameState } from '../game/types'

export type MapMode = 'owners' | 'relations'

export const MAP_RELATIONS = ['you', 'ally', 'peace', 'wary', 'war'] as const
export type MapRelation = (typeof MAP_RELATIONS)[number]

/** Each relation's colour in the diplomacy view. */
export const RELATION_COLORS: Record<MapRelation, number> = {
  you: 0x7dd3fc,
  ally: 0x4ade80,
  peace: 0xa78bfa,
  wary: 0xfbbf24,
  war: 0xef4444,
}

/** Where an empire stands with the player: its own, an ally, at war, at peace but considering war (`Relation.hostile`), or at peace. */
export function relationTo(game: GameState, me: EmpireId, owner: EmpireId): MapRelation {
  if (owner === me) return 'you'
  if (atWar(game, owner, me)) return 'war'
  if (allied(game, owner, me)) return 'ally'
  return relationOf(game, owner, me)?.hostile?.includes(owner) ? 'wary' : 'peace'
}

/** The colour the map shows an empire in: its own (by owner), or its relation's. */
export const mapColor = (game: GameState, me: EmpireId, owner: EmpireId, mode: MapMode): number =>
  mode === 'relations' ? RELATION_COLORS[relationTo(game, me, owner)] : game.empires[owner].color
