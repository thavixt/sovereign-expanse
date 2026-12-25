import type { ComponentProps } from 'react'
import { cn } from './cn'

export type SelectSize = 'sm' | 'md'
export type SelectTone = 'neutral' | 'violet'

const SIZES: Record<SelectSize, string> = {
  sm: 'min-h-8 rounded-md py-1 pr-7 pl-2 text-xs',
  md: 'min-h-9 rounded-lg py-1.5 pr-8 pl-2.5 text-sm',
}

/** The border by tone: neutral, or violet for a select that is armed for something (continuous production). */
const TONES: Record<SelectTone, string> = {
  neutral: 'border-slate-600 enabled:hover:border-slate-400',
  violet: 'border-violet-400 enabled:hover:border-violet-300',
}

interface Props extends Omit<ComponentProps<'select'>, 'size'> {
  size?: SelectSize
  tone?: SelectTone
  /** Full width. */
  block?: boolean
}

/**
 * The game's drop-down: a native `<select>` (so phones and tablets get their own picker, and keyboards work as
 * usual) in the game's look, with its own chevron. Takes every `<select>` prop; `className` goes on the wrapper, for
 * layout (width, margins, flex).
 */
export default function Select({ size = 'sm', tone = 'neutral', block = false, className, children, ...props }: Props) {
  return (
    <span className={cn('relative inline-flex min-w-0', block && 'flex w-full', className)}>
      <select
        {...props}
        className={cn(
          'h-8 w-full min-w-0 cursor-pointer appearance-none truncate border bg-slate-950 text-slate-200 transition focus:border-sky-400 focus:outline-none disabled:cursor-default disabled:opacity-50 [&>option]:bg-slate-900',
          SIZES[size],
          TONES[tone],
        )}
      >
        {children}
      </select>
      <span aria-hidden="true" className={cn('pointer-events-none absolute top-1/2 -translate-y-1/2 text-slate-400', size === 'sm' ? 'right-2 text-[0.6rem]' : 'right-2.5 text-xs')}>
        ▼
      </span>
    </span>
  )
}
