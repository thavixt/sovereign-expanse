import { useTranslation } from 'react-i18next'
import { cn } from './cn'

/** Keys with a name of their own; any other is shown as it is (a letter or digit). */
const NAMED_KEYS = {
  Space: 'keys.space',
  Escape: 'keys.esc'
} as const

/**
 * The key that does what the button it sits in does, as a small keycap. Hidden from screen readers:
 * the button names the key with `aria-keyshortcuts` instead. Shown only from `lg` and with a mouse or trackpad
 * (`any-pointer-fine`): phones and tablets have no keyboard to press it on. `wideOnly`: from `xl` instead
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
      className={cn(wideOnly ? 'hidden any-pointer-fine:xl:inline-block' : 'hidden any-pointer-fine:lg:inline-block', 'min-w-4 rounded border px-1 text-center font-sans text-[10px] leading-4 font-medium', colors, className)}
    >
      {k in NAMED_KEYS ? t(NAMED_KEYS[k as keyof typeof NAMED_KEYS]) : k}
    </kbd>
  )
}
