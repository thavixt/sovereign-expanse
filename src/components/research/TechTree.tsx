import { useEffect, useRef, type ReactNode } from 'react'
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
  /** The node whose card is open beside it, if any (its card shows the level the node stands for). */
  selected: TechId | null
  /** A click on a node: opens its card (or closes it, if open). */
  onSelect: (tech: TechId | null) => void
  /** The open card's contents. */
  renderCard: (tech: TechId) => ReactNode
  /** The node a campaign hint to queue research rings (the first tech that can be started or queued). */
  hintTech: TechId | null
}

const LABEL_W = 112
const NODE_W = 160
const NODE_H = 68
const COL_GAP = 28
const ROW_GAP = 16
const PAD = 8
/** The card's width, and its gap from its node. */
const CARD_W = 320
const CARD_GAP = 10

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
export default function TechTree({ rows, statusOf, progressOf, costOf, queuePositionOf, shownAs, levelsOf, repeatLevelOf, selected, onSelect, renderCard, hintTech }: Props) {
  const { t } = useTranslation()
  const cardRef = useRef<HTMLDivElement>(null)
  const open = selected !== null
  // A press outside the card closes it; one on a node is left to the node (which opens its own card, or closes this one).
  useEffect(() => {
    if (!open) return
    const outside = (e: PointerEvent) => {
      const target = e.target as Element
      if (!cardRef.current?.contains(target) && !target.closest?.('[data-tech-node]')) onSelect(null)
    }
    document.addEventListener('pointerdown', outside, true)
    return () => document.removeEventListener('pointerdown', outside, true)
  }, [open, onSelect])
  const layout = techTreeLayout(rows)
  const width = x(layout.columns) - COL_GAP + PAD
  const height = y(layout.rows) - ROW_GAP + PAD
  const place = new Map(layout.nodes.map((n) => [n.tech, n]))
  const statusWord = (status: TechStatus, queued: number | undefined) =>
    queued !== undefined
      ? t('research.queued', { position: queued })
      : t(status === 'locked' ? 'research.unavailable' : `research.${status}`)
  // The open card beside its node: to its right, or its left near the right edge; level with it, or rising from its
  // bottom in the lower half, so it stays inside the tree.
  const anchor = selected ? layout.nodes.find((n) => n.tech === selected) : undefined
  const cardStyle = anchor && {
    left: x(anchor.col) + NODE_W + CARD_GAP + CARD_W <= width ? x(anchor.col) + NODE_W + CARD_GAP : Math.max(0, x(anchor.col) - CARD_GAP - CARD_W),
    ...(y(anchor.row) + NODE_H / 2 < height / 2 ? { top: y(anchor.row) } : { bottom: height - y(anchor.row) - NODE_H }),
    width: CARD_W,
  }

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
            // Its band: one line, or more where the branch forks.
            style={{ top: y(layout.bands[i].row), height: y(layout.bands[i].lanes) - ROW_GAP - PAD, width: LABEL_W }}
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
          const isSelected = node === selected
          return (
            <Button
              key={node}
              onClick={() => onSelect(isSelected ? null : node)}
              data-tech-node
              aria-haspopup="dialog"
              aria-expanded={isSelected}
              data-hint={tech === hintTech ? 'tech-queue' : undefined}
              aria-pressed={isSelected}
              aria-label={t('research.nodeLabel', { tech: name, status: statusWord(status, queued) })}
              title={`${name}: ${t(`techEffect.${tech}`, TECH_EFFECT_PARAMS[tech])}`}
              className={cn('absolute flex items-center gap-2 rounded-lg border px-1.5 text-left', NODE_CLASS[status], queued !== undefined && 'border-dashed border-sky-400/80!', isSelected && 'ring-2 ring-amber-300 ring-offset-2 ring-offset-slate-900')}
              style={{ left: x(col), top: y(row), width: NODE_W, height: NODE_H }}
            >
              <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-md text-lg', ICON_CLASS[status])} aria-hidden="true">
                {TECH_ICON[tech]}
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="line-clamp-2 text-xs leading-tight font-semibold wrap-break-word hyphens-auto text-slate-100">{name}</span>
                {levels && (
                  <span className="flex items-center gap-1" aria-label={t('research.levelsLabel', { level: levels.done, max: levels.max })}>
                    {Array.from({ length: levels.max }, (_, i) => (
                      <span key={i} className={cn('size-1.5 rounded-full', i < levels.done ? 'bg-emerald-400' : 'bg-slate-600')} />
                    ))}
                  </span>
                )}
                <span className='flex items-center gap-1'>
                  {repeats !== null && repeats > 0 && (
                    <span className="text-[10px] leading-none font-semibold text-amber-300 tabular-nums">{t('research.level', { level: repeats })}</span>
                  )}
                  {status === 'researched' ? null : progress > 0 ? (
                    <span className="h-1.5 rounded-full bg-slate-950">
                      <span className="block h-full rounded-full bg-sky-400" style={{ width: `${Math.min(1, progress / cost) * 100}%` }} />
                    </span>
                  ) : (
                    <span className="text-[11px] text-slate-400 tabular-nums">{cost}</span>
                  )}
                </span>
              </span>
              {queued !== undefined && (
                <span className="absolute -top-2 -right-2 flex size-5 items-center justify-center rounded-full bg-sky-500 text-[11px] font-bold text-slate-950 tabular-nums" aria-hidden="true">
                  {queued}
                </span>
              )}
            </Button>
          )
        })}

        {anchor && selected && (
          <div ref={cardRef} role="dialog" aria-label={t(`tech.${shownAs(selected)}`)} className="absolute z-10 rounded-lg bg-slate-900 shadow-2xl shadow-black/60" style={cardStyle}>
            {renderCard(shownAs(selected))}
          </div>
        )}
      </div>
    </div>
  )
}
