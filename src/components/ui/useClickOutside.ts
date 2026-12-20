import { useEffect, type RefObject } from 'react'

/**
 * Closes a popover (the top bar's credits breakdown, goal card, ⋯ list) when a click or tap lands
 * anywhere outside `ref`, while it is open. The press inside, on its own toggle button for one, is left
 * to that button.
 */
export function useClickOutside(ref: RefObject<HTMLElement | null>, open: boolean, close: () => void) {
  useEffect(() => {
    if (!open) return
    const outside = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) close()
    }
    document.addEventListener('pointerdown', outside, true)
    return () => document.removeEventListener('pointerdown', outside, true)
  }, [ref, open, close])
}
