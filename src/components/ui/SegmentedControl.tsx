import Button from './Button'
import clsx from 'clsx'
interface Option<T> {
  value: T
  label: string
  /** Small second line under the label. */
  hint?: string
  /** Shown but not selectable (with `title` explaining why, if given). */
  disabled?: boolean
  title?: string
}

interface Props<T> {
  value: T
  options: Option<T>[]
  onChange: (value: T) => void
}

/** A row of mutually exclusive buttons, sharing the width equally (long labels wrap: on a phone, five fit). */
export default function SegmentedControl<T extends string | number>({ value, options, onChange }: Props<T>) {
  return (
    <div className="grid auto-cols-fr grid-flow-col gap-0.5 rounded-lg border border-slate-600 bg-slate-950 p-0.5">
      {options.map((o) => (
        <Button
          key={o.value}
          aria-pressed={o.value === value}
          disabled={o.disabled}
          title={o.title}
          onClick={() => onChange(o.value)}
          className={clsx('min-w-0 rounded-md px-0.5 py-1.5 text-xs break-words hyphens-auto transition sm:px-2 sm:text-sm disabled:cursor-not-allowed disabled:opacity-35', o.value === value ? 'bg-sky-500/20 text-sky-200 ring-1 ring-sky-400/60' : 'text-slate-400 enabled:hover:text-slate-200')}
        >
          {o.label}
          {o.hint && <span className="block text-[10px] text-slate-500">{o.hint}</span>}
        </Button>
      ))}
    </div>
  )
}
