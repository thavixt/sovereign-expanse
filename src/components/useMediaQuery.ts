import { useSyncExternalStore } from 'react'

/** Screens wide enough for side panels as cards (Tailwind's `lg`): Diplomacy then sits on the left, as the fleet list does. */
export const WIDE_PANELS = '(min-width: 1024px)'

/** Whether a CSS media query matches now, following changes (false where there is no matchMedia, e.g. in tests). */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      if (typeof window.matchMedia !== 'function') return () => {}
      const list = window.matchMedia(query)
      list.addEventListener('change', onChange)
      return () => list.removeEventListener('change', onChange)
    },
    () => typeof window.matchMedia === 'function' && window.matchMedia(query).matches,
    () => false,
  )
}
