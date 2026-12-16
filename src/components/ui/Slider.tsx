interface Props {
  value: number
  min: number
  max: number
  step: number
  onChange: (value: number) => void
  /** Accessible name (the visible label is usually next to it). */
  label: string
  /** The value as shown next to the slider, e.g. "70%". */
  valueText: string
  disabled?: boolean
}

/** A horizontal slider with its value beside it. */
export default function Slider({ value, min, max, step, onChange, label, valueText, disabled }: Props) {
  return (
    <div className="flex w-44 shrink-0 items-center gap-2">
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        aria-label={label}
        aria-valuetext={valueText}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-6 min-w-0 flex-1 cursor-pointer accent-sky-500 disabled:cursor-default disabled:opacity-40"
      />
      <span className="w-10 text-right text-xs text-slate-400 tabular-nums">{valueText}</span>
    </div>
  )
}
