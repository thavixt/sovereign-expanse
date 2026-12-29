import { useEffect } from 'react'
import { isLetter } from './keys'

/**
 * Letter keys for a dialog's buttons, by letter (e.g. `{ y: accept, n: decline }`; omit a key or give
 * `undefined` to leave it out). They come before the game's own keys (heard first, in the capture phase, and
 * kept from the rest), so a dialog may use letters the map uses for something else while it is open.
 */
export function useDialogKeys(keys: Record<string, (() => void) | undefined | false>, enabled = true) {
  useEffect(() => {
    if (!enabled) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return
      for (const [letter, action] of Object.entries(keys)) {
        if (!action || !isLetter(e, letter)) continue
        e.preventDefault()
        e.stopImmediatePropagation()
        action()
        return
      }
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  })
}
