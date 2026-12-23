// Several humans in one game (online play, docs/MULTIPLAYER.md). Each human's empire has `isPlayer`;
// `playerId` is only the first (the host's), kept for saves and the campaign. Which empire a device
// commands is the interface's business (the store's `me`), never part of the state, which must be the
// same on every device. Each AI empire may have a difficulty of its own.
import { emptyMemory } from './ai/memory'
import { logEvent } from './state'
import { DIFFICULTIES, type Difficulty, type EmpireId, type GameMessage, type GameResult, type GameState } from './types'

/** A game with more than one human (`GameOptions.players`). Stays so when one of them is handed to the AI. */
export const severalHumans = (state: GameState): boolean => (state.options.players?.length ?? 1) > 1

/** The empires humans command now, in turn order. */
export const humansOf = (state: GameState): EmpireId[] => state.empireOrder.filter((id) => state.empires[id].isPlayer)

/** The difficulty an AI empire plays at: its own (an AI seat, or a human's empire handed over), else the game's. */
export const difficultyOf = (state: GameState, empireId: EmpireId): Difficulty =>
  state.empires[empireId]?.difficulty ?? state.options.difficulty

/** How the game ended for one empire (a device's `me`): with several humans, a victory only for the winner. */
export function resultFor(state: GameState, empireId: EmpireId): GameResult | null {
  const outcome = state.outcome
  if (!outcome) return null
  if (outcome.winner === undefined) return outcome.result
  return outcome.winner === empireId ? 'victory' : 'defeat'
}

export function validateHandToAi(state: GameState, empireId: EmpireId, difficulty: Difficulty): GameMessage | null {
  if (!severalHumans(state) || state.campaign) return { key: 'error.notFound' }
  if (!state.empires[empireId].isPlayer) return { key: 'error.alreadyAi' }
  // The host's own empire stays theirs: the game would have nobody keeping it in step.
  if (empireId === state.playerId) return { key: 'error.notFound' }
  return (DIFFICULTIES as readonly string[]).includes(difficulty) ? null : { key: 'error.notFound' }
}

/** The empire becomes the AI's for good: it gets a memory of its own (from now on) and the difficulty chosen. */
export function handToAi(state: GameState, empireId: EmpireId, difficulty: Difficulty): GameState {
  const empire = { ...state.empires[empireId], isPlayer: false, difficulty }
  const s: GameState = { ...state, empires: { ...state.empires, [empireId]: empire }, ai: { ...state.ai, [empireId]: emptyMemory() } }
  let logged = s
  for (const id of s.empireOrder) logged = logEvent(logged, id, { key: 'log.handedToAi', params: { empire: empireId } })
  return logged
}
