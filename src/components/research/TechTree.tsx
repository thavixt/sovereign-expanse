import { useTranslation } from 'react-i18next'
import type { TechId } from '../../game/types'
import { TECH_ICON } from '../icons'
import { techTreeLayout } from './techTreeLayout'
import type { TechStatus } from './TechCard'
import { TECH_EFFECT_PARAMS } from './techText'
import Button from '../ui/Button'
import { cn } from '../ui/cn'

interface Props {
  /** A row per branch, top to bottom, with its title. */
  rows: readonly { id: string; title: string; techs: readonly TechId[] }[]
  statusOf: (tech: TechId) => TechStatus
  /** Points already put into a tech. */
  progressOf: (tech: TechId) => number
  /** Its research cost for the empire (a repeatable's grows with each level). */
  costOf: (tech: TechId) => number
  /** Its place in the research queue (1 = next), if queued. */
  queuePositionOf: (tech: TechId) => number | undefined
  /** The level a node stands for: a base tech with upgrades shows whichever comes next. */
  shownAs: (tech: TechId) => TechId
  /** For a tech with upgrades: its levels researched, of how many (pips on its node). */
  levelsOf: (tech: TechId) => { done: number; max: number } | null
  /** For a repeatable: the level reached. */
  repeatLevelOf: (tech: TechId) => number | null
  selected: TechId | null
  onSelect: (tech: TechId) => void
}

const LABEL_W = 112
const NODE_W = 160
const NODE_H = 68
const COL_GAP = 28
const ROW_GAP = 16
const PAD = 8

const NODE_CLASS: Record<TechStatus, string> = {
  researched: 'border-emerald-500/50 bg-emerald-950/60',
  researching: 'border-sky-400 bg-sky-950/70 shadow-[0_0_14px_rgb(56_189_248/0.45)]',
  available: 'border-slate-500 bg-slate-800 hover:border-sky-400',
  locked: 'border-slate-700 bg-slate-900 text-slate-400 hover:border-slate-500',
}
const ICON_CLASS: Record<TechStatus, string> = {
  researched: 'bg-emerald-500/20',
  researching: 'bg-sky-500/25',
  available: 'bg-slate-700',
  locked: 'bg-slate-800 grayscale opacity-70',
}
const EDGE_CLASS: Record<TechStatus, string> = {
  researched: 'stroke-emerald-500/70',
  researching: 'stroke-sky-400',
  available: 'stroke-slate-400',
  locked: 'stroke-slate-600',
}

const x = (col: number) => LABEL_W + PAD + col * (NODE_W + COL_GAP)
const y = (row: number) => PAD + row * (NODE_H + ROW_GAP)

/**
 * The tech tree as a graph: a row per branch, a node per tech, a line from each to the techs it opens. A
 * base tech's upgrades share its node, which shows the next level and pips for those researched.
 */
export default function TechTree({ rows, statusOf, progressOf, costOf, queuePositionOf, shownAs, levelsOf, repeatLevelOf, selected, onSelect }: Props) {
  const { t } = useTranslation()
  const layout = techTreeLayout(rows)
  const width = x(layout.columns) - COL_GAP + PAD
  const height = y(rows.length) - ROW_GAP + PAD
  const place = new Map(layout.nodes.map((n) => [n.tech, n]))
  const statusWord = (status: TechStatus, queued: number | undefined) =>
    queued !== undefined
      ? t('research.queued', { position: queued })
      : t(status === 'locked' ? 'research.unavailable' : `research.${status}`)

  return (
    <div className="overflow-x-auto pb-2" role="group" aria-label={t('research.treeLabel')}>
      <div className="relative" style={{ width, height }}>
        <svg className="pointer-events-none absolute inset-0" width={width} height={height} aria-hidden="true">
          {layout.edges.map(({ from, to }) => {
            const a = place.get(from)!
            const b = place.get(to)!
            const x1 = x(a.col) + NODE_W
            const y1 = y(a.row) + NODE_H / 2
            const x2 = x(b.col)
            const y2 = y(b.row) + NODE_H / 2
            const mid = (x1 + x2) / 2
            const status = statusOf(to)
            return (
              <path
                key={`${from}-${to}`}
                d={`M ${x1} ${y1} C ${mid} ${y1}, ${mid} ${y2}, ${x2} ${y2}`}
                fill="none"
                strokeWidth={status === 'researching' ? 3 : 2}
                strokeDasharray={status === 'locked' ? '5 4' : undefined}
                className={EDGE_CLASS[status]}
              />
            )
          })}
        </svg>

        {rows.map((row, i) => (
          <h3
            key={row.id}
            className={cn('absolute left-0 flex items-center pr-2 text-sm leading-tight font-semibold', row.id === 'species' ? 'text-amber-200' : 'text-violet-300')}
            style={{ top: y(i), height: NODE_H, width: LABEL_W }}
          >
            {row.title}
          </h3>
        ))}

        {layout.nodes.map(({ tech: node, row, col }) => {
          const tech = shownAs(node)
          const status = statusOf(tech)
          const progress = progressOf(tech)
          const queued = queuePositionOf(tech)
          const cost = costOf(tech)
          const name = t(`tech.${tech}`)
          const levels = levelsOf(tech)
          const repeats = repeatLevelOf(tech)
          const isSelected = tech === selected
          return (
            <Button
              key={node}
              onClick={() => onSelect(tech)}
              aria-pressed={isSelected}
              aria-label={t('research.nodeLabel', { tech: name, status: statusWord(status, queued) })}
              title={`${name}: ${t(`techEffect.${tech}`, TECH_EFFECT_PARAMS[tech])}`}
              className={cn('absolute flex items-center gap-2 rounded-lg border px-1.5 text-left', NODE_CLASS[status], queued !== undefined && 'border-dashed !border-sky-400/80', isSelected && 'ring-2 ring-amber-300 ring-offset-2 ring-offset-slate-900')}
              style={{ left: x(col), top: y(row), width: NODE_W, height: NODE_H }}
            >
              <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-md text-lg', ICON_CLASS[status])} aria-hidden="true">
                {TECH_ICON[tech]}
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="line-clamp-2 text-xs leading-tight font-semibold break-words hyphens-auto text-slate-100">{name}</span>
                {levels && (
                  <span className="flex items-center gap-1" aria-label={t('research.levelsLabel', { level: levels.done, max: levels.max })}>
                    {Array.from({ length: levels.max }, (_, i) => (
                      <span key={i} className={cn('size-1.5 rounded-full', i < levels.done ? 'bg-emerald-400' : 'bg-slate-600')} />
                    ))}
                  </span>
                )}
                {repeats !== null && repeats > 0 && (
                  <span className="text-[10px] leading-none font-semibold text-amber-300 tabular-nums">{t('research.level', { level: repeats })}</span>
                )}
                {status === 'researched' ? (
                  <span className="text-[11px] text-emerald-300">✓</span>
                ) : progress > 0 ? (
                  <span className="h-1.5 rounded-full bg-slate-950">
                    <span className="block h-full rounded-full bg-sky-400" style={{ width: `${Math.min(1, progress / cost) * 100}%` }} />
                  </span>
                ) : (
                  <span className="text-[11px] text-slate-400 tabular-nums">{cost}</span>
                )}
              </span>
              {queued !== undefined && (
                <span className="absolute -top-2 -right-2 flex size-5 items-center justify-center rounded-full bg-sky-500 text-[11px] font-bold text-slate-950 tabular-nums" aria-hidden="true">
                  {queued}
                </span>
              )}
            </Button>
          )
        })}
      </div>
    </div>
  )
}
