import type { ReactNode } from 'react'
import { DOMINANCE } from '../../game/data/endgame'
import { useTranslation } from 'react-i18next'
import { SYSTEM_COUNT } from '../../game/data/galaxy'
import { GALAXY_SIZES, type GalaxySize } from '../../game/types'
import Button from '../ui/Button'
import SegmentedControl from '../ui/SegmentedControl'
import Toggle from '../ui/Toggle'
import { FIELD_LABEL, randomSeed, TEXT_INPUT } from './fields'
import { cn } from '../ui/cn'

export type GalaxyChoice = { galaxySize: GalaxySize; randomEvents: boolean; diplomacy: boolean; megaprojects: boolean; dominance: boolean; freeFlight: boolean }

/** A switch with its name and explanation. */
function ToggleRow({ title, hint, checked, onChange }: { title: string; hint: string; checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span>
        <span className="block text-sm text-slate-200">{title}</span>
        <span className="block text-xs text-slate-400">{hint}</span>
      </span>
      <Toggle checked={checked} onChange={onChange} label={title} />
    </div>
  )
}

/**
 * The galaxy: its size, the seed and the rules switched on (random events, diplomacy, megaprojects, dominance victory, free flight).
 * Shared by the new game dialogs. `extra` goes under the size: what only one of them has (a solo game's
 * rivals and difficulty; online, the lobby's seats decide those).
 */
export default function GalaxyFields({
  value,
  onChange,
  seed,
  onSeedChange,
  extra,
}: {
  value: GalaxyChoice
  onChange: (change: Partial<GalaxyChoice>) => void
  seed: string
  onSeedChange: (seed: string) => void
  extra?: ReactNode
}) {
  const { t } = useTranslation()
  const { galaxySize, randomEvents, diplomacy, megaprojects, dominance, freeFlight } = value
  return (
    <div className="grid grid-cols-1 gap-x-8 gap-y-4 md:grid-cols-2">
      <div className="space-y-4">
        <div>
          <span className={FIELD_LABEL}>{t('start.galaxySize')}</span>
          <SegmentedControl
            value={galaxySize}
            options={GALAXY_SIZES.map((size) => ({ value: size, label: t(`galaxySize.${size}`), hint: t('galaxySize.systems', { count: SYSTEM_COUNT[size] }) }))}
            onChange={(size) => onChange({ galaxySize: size })}
          />
        </div>
        {extra}
      </div>

      <div className="space-y-4">
        <div>
          <label htmlFor="seed" className={FIELD_LABEL}>
            {t('start.seed')}
          </label>
          <div className="flex gap-2">
            <input id="seed" value={seed} maxLength={40} onChange={(e) => onSeedChange(e.target.value)} className={cn('min-w-0 flex-1 font-mono', TEXT_INPUT)} />
            <Button onClick={() => onSeedChange(randomSeed())} variant="outline" size="sm" className="py-0">
              {t('start.randomSeed')}
            </Button>
          </div>
        </div>
        <ToggleRow title={t('start.randomEvents')} hint={t('start.randomEventsHint')} checked={randomEvents} onChange={(on) => onChange({ randomEvents: on })} />
        <ToggleRow title={t('start.diplomacy')} hint={t('start.diplomacyHint')} checked={diplomacy} onChange={(on) => onChange({ diplomacy: on })} />
        <ToggleRow title={t('start.megaprojects')} hint={t('start.megaprojectsHint')} checked={megaprojects} onChange={(on) => onChange({ megaprojects: on })} />
        <ToggleRow title={t('start.dominance')} hint={t('start.dominanceHint', { share: Math.round(DOMINANCE.share * 100), days: DOMINANCE.days })} checked={dominance} onChange={(on) => onChange({ dominance: on })} />
        <ToggleRow title={t('start.freeFlight')} hint={t('start.freeFlightHint')} checked={freeFlight} onChange={(on) => onChange({ freeFlight: on })} />
      </div>
    </div>
  )
}
