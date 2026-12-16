// The sounds of the player's orders, played by the store as it applies them.
import { playSound } from './engine'
import { commandSound } from './gameSounds'
import type { Command } from '../game/types'

/** Plays the sound of each kind of order among those applied (once per kind). */
export function playOrderSounds(commands: readonly Command[]): void {
  const sounds = new Set(commands.map(commandSound).filter((s) => s !== null))
  for (const sound of sounds) playSound(sound)
}
