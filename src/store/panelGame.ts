// The game for panels that show much of it (the system, fleet and planet panels, the colonies table,
// research, diplomacy). Selecting all of `game` re-renders a component on every tick, up to 40 times a
// second at 4×; this hands them a new game at once when an order or anything else changes it, but while
// time runs at most every PANEL_REFRESH_MS, which is plenty for numbers that change daily.
import { useSyncExternalStore } from 'react'
import type { GameState } from '../game/types'
import { useGameStore } from './gameStore'

/** How often panels follow the game while time runs. */
export const PANEL_REFRESH_MS = 250

let shown: GameState | null = useGameStore.getState().game
let timer: ReturnType<typeof setTimeout> | null = null
const listeners = new Set<() => void>()

function show() {
  timer = null
  shown = useGameStore.getState().game
  for (const listener of listeners) listener()
}

useGameStore.subscribe(({ game }, { game: before }) => {
  if (game === shown) return
  // Time running: the same game a tick further on. Anything else (an order, a new or loaded game) at once.
  // (A game keeps its systems object from start to end; a new or loaded game has another.)
  const ticked = game !== null && before !== null && game.systems === before.systems && game.tick !== before.tick
  if (!ticked) {
    if (timer) clearTimeout(timer)
    show()
  } else timer ??= setTimeout(show, PANEL_REFRESH_MS)
})

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** The game, following time a few times a second rather than every tick. */
export const usePanelGame = (): GameState | null => useSyncExternalStore(subscribe, () => shown)
