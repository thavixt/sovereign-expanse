import type { ComponentProps } from 'react'
import { cn } from './cn'
import Kbd from './Kbd'

/**
 * How a button looks:
 * - `solid`: filled, for the action a dialog or panel is about (Start, Join, Accept).
 * - `outline`: a bordered button, the everyday kind (Patrol…, Copy code, Leave).
 * - `soft`: a tinted fill and border, for big choices beside a solid one (the start screen's Campaign).
 * - `ghost`: just text that lights up on hover (✕, small links).
 * Without a variant the button is unstyled, for the ones that are something else (tiles, rows, tabs).
 */
export type ButtonVariant = 'solid' | 'outline' | 'soft' | 'ghost'
export type ButtonTone = 'neutral' | 'sky' | 'amber' | 'emerald' | 'red' | 'violet' | 'orange' | 'fuchsia'
export type ButtonSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl'

/** Classes by variant and tone. Written out whole: Tailwind only finds class names that appear in full. */
const TONES: Record<ButtonVariant, Partial<Record<ButtonTone, string>>> = {
  solid: {
    sky: 'bg-sky-500 font-semibold text-slate-950 enabled:hover:bg-sky-400',
    amber: 'bg-amber-500 font-semibold text-slate-950 enabled:hover:bg-amber-400',
    emerald: 'bg-emerald-500 font-semibold text-slate-950 enabled:hover:bg-emerald-400',
    red: 'bg-red-700 font-semibold text-white enabled:hover:bg-red-600',
    neutral: 'bg-slate-700 font-semibold text-slate-100 enabled:hover:bg-slate-600',
  },
  outline: {
    neutral: 'border border-slate-600 text-slate-200 enabled:hover:border-slate-400 enabled:hover:text-white',
    sky: 'border border-sky-500/60 text-sky-200 enabled:hover:border-sky-400',
    amber: 'border border-amber-600/70 text-amber-200 enabled:hover:border-amber-400',
    emerald: 'border border-emerald-600/70 text-emerald-200 enabled:hover:border-emerald-400',
    red: 'border border-red-600/70 text-red-200 enabled:hover:border-red-400',
    violet: 'border border-violet-500/70 text-violet-200 enabled:hover:border-violet-300',
    orange: 'border border-orange-600/70 text-orange-200 enabled:hover:border-orange-400',
    fuchsia: 'border border-fuchsia-600/70 text-fuchsia-200 enabled:hover:border-fuchsia-400',
  },
  soft: {
    sky: 'border border-sky-400/60 bg-sky-400/10 font-semibold text-sky-200 enabled:hover:border-sky-300 enabled:hover:bg-sky-400/20',
    amber: 'border border-amber-400/60 bg-amber-400/10 font-semibold text-amber-200 enabled:hover:border-amber-300 enabled:hover:bg-amber-400/20',
    emerald: 'border border-emerald-400/60 bg-emerald-400/10 font-semibold text-emerald-200 enabled:hover:border-emerald-300 enabled:hover:bg-emerald-400/20',
  },
  ghost: {
    neutral: 'text-slate-500 enabled:hover:text-white',
    red: 'text-slate-500 enabled:hover:text-red-300',
  },
}

/** An `active` (pressed, armed, chosen) button, by variant and tone. */
const ACTIVE: Record<ButtonVariant, Partial<Record<ButtonTone, string>>> = {
  solid: {},
  outline: {
    neutral: 'border-slate-400 bg-slate-800 text-white',
    sky: 'border-sky-400 bg-sky-900/60 text-sky-100',
    amber: 'border-amber-400 bg-amber-900/60 text-amber-100',
    emerald: 'border-emerald-400 bg-emerald-900/60 text-emerald-100',
    red: 'border-red-400 bg-red-900/60 text-red-100',
    violet: 'border-violet-300 bg-violet-900/60 text-violet-100',
    orange: 'border-orange-400 bg-orange-900/60 text-orange-100',
    fuchsia: 'border-fuchsia-400 bg-fuchsia-900/60 text-fuchsia-100',
  },
  soft: {},
  ghost: { neutral: 'text-white' },
}

const SIZES: Record<ButtonSize, string> = {
  xs: 'rounded-md px-2 py-0.5 text-xs',
  sm: 'rounded-lg px-3 py-1.5 text-sm',
  md: 'rounded-lg px-4 py-2 text-sm',
  lg: 'rounded-lg px-6 py-3',
  xl: 'rounded-lg p-4',
}

/** The keycap's colours on each kind of button (dark on a filled one). */
const KBD_COLORS: Partial<Record<ButtonVariant, Partial<Record<ButtonTone, string>>>> = {
  solid: {
    sky: 'border-slate-950/30 bg-sky-400/60 text-slate-950/80',
    amber: 'border-slate-950/30 bg-amber-400/60 text-slate-950/80',
    emerald: 'border-slate-950/30 bg-emerald-400/60 text-slate-950/80',
  },
  soft: {
    sky: 'border-sky-300/50 bg-sky-950/40 text-sky-200/80',
    amber: 'border-amber-300/50 bg-amber-950/40 text-amber-200/80',
    emerald: 'border-emerald-300/50 bg-emerald-950/40 text-emerald-200/80',
  },
}

export type ButtonProps = ComponentProps<'button'> & {
  variant?: ButtonVariant
  /** The colour (default: sky for `solid` and `soft`, neutral otherwise). */
  tone?: ButtonTone
  /** Padding, corners and text size (default: `md` for `solid`, `outline` and `soft`; none for `ghost`). */
  size?: ButtonSize
  /** Pressed, armed or chosen: shown filled (see `ACTIVE`). Set `aria-pressed` too where it is a toggle. */
  active?: boolean
  /** The full width of its container. */
  block?: boolean
  /** The key that does the same: `aria-keyshortcuts`, and a keycap after the label. */
  shortcut?: string
  /** The keycap only on wide screens (crowded rows, such as the top bar). */
  shortcutWideOnly?: boolean
}

/**
 * Every button in the interface: a plain `<button>` (`type="button"` unless told otherwise) that takes
 * everything a `<button>` does, `ref` included. With a `variant` it has the game's look; `className`
 * then adds to or overrides it (later Tailwind classes win: see `cn`).
 */
export default function Button({
  className,
  type = 'button',
  variant,
  tone,
  size,
  active = false,
  block = false,
  shortcut,
  shortcutWideOnly = false,
  children,
  ...props
}: ButtonProps) {
  const color = tone ?? (variant === 'solid' || variant === 'soft' ? 'sky' : 'neutral')
  const padding = size ?? (variant && variant !== 'ghost' ? 'md' : undefined)
  return (
    // oxlint-disable-next-line react/button-has-type -- the type is the caller's, "button" by default
    <button
      type={type}
      aria-keyshortcuts={shortcut}
      className={cn(
        variant && 'inline-flex items-center justify-center gap-2 transition disabled:cursor-not-allowed disabled:opacity-40',
        variant && TONES[variant][color],
        variant && active && ACTIVE[variant][color],
        padding && SIZES[padding],
        block && 'w-full',
        className,
      )}
      {...props}
    >
      {children}
      {shortcut && <Kbd k={shortcut} wideOnly={shortcutWideOnly} colors={(variant && KBD_COLORS[variant]?.[color]) || undefined} />}
    </button>
  )
}
