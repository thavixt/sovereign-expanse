import { useTranslation } from 'react-i18next'
import { TECHS } from '../../game/data/techs'
import type { Price } from '../../game/economy/money'
import type { TechId } from '../../game/types'
import Cost from '../ui/Cost'
import { TECH_ICON } from '../icons'
import { TECH_EFFECT_PARAMS } from './techText'
import Button from '../ui/Button'
import { cn } from '../ui/cn'

export type TechStatus = 'researched' | 'researching' | 'available' | 'locked'

interface Props {
  tech: TechId
  status: TechStatus
  /** Points already put into it. */
  progress: number
  /** Start (or switch to) this project; omitted where it can't be chosen. */
  onResearch?: () => void
  /** Stop researching it (only while it is the current project). */
  onStop?: () => void
  /** Its place in the research queue (1 = next), if it is queued. */
  queuePosition?: number
  /** Add it to the queue (with its missing prerequisites). */
  onQueue?: () => void
  /** Take it out of the queue. */
  onUnqueue?: () => void
  /** What starting it costs; null once paid for (or researched). */
  price: Price | null
  /** What the empire has, to mark what it can't afford. */
  have: { credits: number; alloys: number }
  /** Its research cost for the empire (a repeatable's grows with each level). */
  cost: number
  /** The first tech it needs that the empire lacks (shown while locked). */
  needs: TechId | null
  /** For a base tech or upgrade: its level and how many there are. */
  levels?: { level: number; max: number }
  /** For a repeatable: the level reached. */
  repeatLevel?: number
}

const STATUS_CLASS: Record<TechStatus, string> = {
  researched: 'border-emerald-500/40 bg-emerald-500/10',
  researching: 'border-sky-400 bg-sky-500/10 ring-1 ring-sky-400/50',
  available: 'border-slate-600 bg-slate-800/50',
  locked: 'border-slate-800 bg-slate-900/60 opacity-60',
}
/** A queued tech (available or locked): planned, so shown in full. */
const QUEUED_CLASS = 'border-dashed border-sky-500/60 bg-slate-800/50'

/** One technology in the tree: its name, effect, cost and what can be done with it. */
export default function TechCard({ tech, status, progress, onResearch, onStop, queuePosition, onQueue, onUnqueue, price, have, cost, needs, levels, repeatLevel }: Props) {
  const { t } = useTranslation()
  const def = TECHS[tech]
  const share = Math.min(1, progress / cost)

  const queued = queuePosition !== undefined

  return (
    <div className={cn('min-h-44 rounded-lg border p-2.5 text-sm', queued ? QUEUED_CLASS : STATUS_CLASS[status])}>
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-semibold text-slate-100">
          <span aria-hidden="true">{TECH_ICON[tech]}</span> {t(`tech.${tech}`)}
        </span>
        <span className="shrink-0 text-xs text-slate-500">
          {repeatLevel === undefined && t('research.tier', { tier: def.tier })}
          {levels && ` · ${t('research.levelOf', { level: levels.level, max: levels.max })}`}
        </span>
      </div>
      <p className="mt-1 text-xs leading-snug text-slate-300">{t(`techEffect.${tech}`, TECH_EFFECT_PARAMS[tech])}</p>
      {repeatLevel !== undefined && (
        <p className="mt-1 text-xs leading-snug text-amber-200/90">
          <span className="font-semibold">{repeatLevel > 0 ? t('research.levelReached', { level: repeatLevel }) : t('research.notResearched')}.</span> {t('research.repeatable')}
        </p>
      )}

      {status !== 'researched' && progress > 0 && (
        <div className="mt-2">
          <div
            className="h-1.5 rounded-full bg-slate-950"
            role="progressbar"
            aria-label={t(`tech.${tech}`)}
            aria-valuemin={0}
            aria-valuemax={cost}
            aria-valuenow={Math.floor(progress)}
          >
            <div className="h-full rounded-full bg-sky-400" style={{ width: `${share * 100}%` }} />
          </div>
        </div>
      )}

      <div className="mt-2 flex flex-col gap-1 text-xs">
        <span className="text-slate-400 tabular-nums">
          {status === 'researched'
            ? `✓ ${t('research.researched')}`
            : progress > 0
              ? t('research.progress', { points: Math.floor(progress), cost })
              : t('research.cost', { cost })}
        </span>
        {status !== 'researched' && (
          <span className="flex items-center gap-1.5 text-slate-400" title={t('research.priceHint')}>
            {price ? (
              <>
                {t('research.price')} <Cost credits={price.credits} alloys={price.alloys} have={have} />
              </>
            ) : (
              `✓ ${t('research.paid')}`
            )}
          </span>
        )}
        {status === 'locked' && needs && !queued && <span className="text-slate-500">{t('research.locked', { tech: t(`tech.${needs}`) })}</span>}
      </div>

      <div className="mt-2 flex items-center justify-between gap-2 text-xs">
        {queued && (
          <span className="flex items-center gap-1.5">
            <span className="font-semibold text-sky-300">{t('research.queued', { position: queuePosition })}</span>
            {onUnqueue && (
              <Button onClick={onUnqueue} aria-label={t('research.unqueue', { tech: t(`tech.${tech}`) })} variant="outline" size="xs">
                ✕
              </Button>
            )}
          </span>
        )}
        {(status === 'available' || status === 'locked') && (
          <span className="flex items-center gap-1.5">
            {!queued && onQueue && (
              <Button onClick={onQueue} title={t('research.queueHint')} variant="outline" size="xs" data-hint="tech-queue">
                {t('research.queue')}
              </Button>
            )}
            {status === 'available' && onResearch && (
              <Button
                onClick={onResearch}
                variant="solid" size="xs"
              >
                {progress > 0 ? t('research.resume') : t('research.start')}
              </Button>
            )}
          </span>
        )}
        {status === 'researching' && (
          <span className="flex items-center gap-2">
            <span className="font-semibold text-sky-300">{t('research.researching')}</span>
            {onStop && (
              <Button onClick={onStop} variant="outline" size="xs">
                {t('research.pause')}
              </Button>
            )}
          </span>
        )}
      </div>
    </div>
  )
}
