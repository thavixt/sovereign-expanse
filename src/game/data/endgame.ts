// The endgame (docs/ENDGAME.md): surrender and dominance victory.

/** A beaten computer rival offers to surrender (diplomacy/capitulation.ts). */
export const CAPITULATION = {
  /** Only with at most this many empires left in the game. */
  maxEmpires: 3,
  /** Its people at most this × the people of the victor's colonies it has seen… */
  populationRatio: 0.25,
  /** …and its fleets at most this × the victor's forces it has seen. */
  strengthRatio: 0.5,
  /** Refused or lapsed, it doesn't offer again for this many days. */
  cooldownDays: 60,
} as const

/** Dominance victory (dominance.ts). */
export const DOMINANCE = {
  /** The share of all the people in the galaxy's colonies that makes an empire dominant. */
  share: 0.75,
  /** Days it must stay dominant to win. */
  days: 180,
  /** Everyone is warned when this many days are left. */
  warningDays: 30,
} as const
