import { useTranslation } from 'react-i18next'

/** Keys with a name of their own; any other is shown as it is (a letter or digit). */
const NAMED = { Space: 'keys.space', Escape: 'keys.esc' } as const

/**
 * The key that does what the button it sits in does, as a small keycap. Hidden from screen readers:
 * the button names the key with `aria-keyshortcuts` instead. `wideOnly`: shown on wide screens only
 * (where a crowded row has room for it). `colors`: border, background and text classes in place of the
 * default dark ones, for a keycap on a coloured button (passed in `className` they would clash with the
 * defaults, and the stylesheet's order, not the class list's, would pick the winner).
 */
const DARK = 'border-slate-600/80 bg-slate-950/60 text-slate-400'

export default function Kbd({ k, className = '', colors = DARK, wideOnly = false }: { k: string; className?: string; colors?: string; wideOnly?: boolean }) {
  const { t } = useTranslation()
  return (
    <kbd
      aria-hidden="true"
      className={`${wideOnly ? 'hidden 2xl:inline-block' : 'inline-block'} min-w-4 rounded border px-1 text-center font-sans text-[10px] leading-4 font-medium ${colors} ${className}`}
    >
      {k in NAMED ? t(NAMED[k as keyof typeof NAMED]) : k}
    </kbd>
  )
}
