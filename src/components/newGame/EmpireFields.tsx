import { useTranslation } from 'react-i18next'
import { EMPIRE_COLORS, EMPIRE_NAME_MAX } from '../../game/data/empires'
import { SPECIES_IDS, type SpeciesId } from '../../game/data/species'
import { cssColor } from '../../i18n/message'
import SpeciesCard from '../SpeciesCard'
import SpeciesPreview from '../SpeciesPreview'
import { speciesLabel } from '../speciesText'
import Button from '../ui/Button'
import SegmentedControl from '../ui/SegmentedControl'
import { FIELD_LABEL, TEXT_INPUT } from './fields'
import { cn } from '../ui/cn'

export type EmpireChoice = { empireName: string; empireColor: number; species: SpeciesId }

/**
 * The player's own empire: species (with its card and ships), name and colour. Shared by the new game
 * dialogs; online, `takenColors` are other seats' and can't be picked.
 */
export default function EmpireFields({
  value,
  onChange,
  takenColors = [],
  namePlaceholder,
}: {
  value: EmpireChoice
  onChange: (change: Partial<EmpireChoice>) => void
  takenColors?: readonly number[]
  /** The name field's hint, where an empty name means something else than a random one. */
  namePlaceholder?: string
}) {
  const { t } = useTranslation()
  const { empireName, empireColor, species } = value
  return (
    <div className="space-y-4">
      <div>
        <span className={FIELD_LABEL}>{t('start.species')}</span>
        <SegmentedControl value={species} options={SPECIES_IDS.map((id) => ({ value: id, label: speciesLabel(t, id) }))} onChange={(id) => onChange({ species: id })} />
        <div className="mt-2 flex min-h-16 items-center gap-3 rounded-lg border border-slate-700/70 bg-slate-950/50 px-3 py-2">
          <div className="min-w-0 flex-1">
            <SpeciesCard species={species} />
          </div>
          <div className="hidden sm:block">
            <SpeciesPreview species={species} color={empireColor} />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-x-8 gap-y-4 md:grid-cols-2">
        <div>
          <label htmlFor="empire-name" className={FIELD_LABEL}>
            {t('start.empireName')}
          </label>
          <input
            id="empire-name"
            value={empireName}
            maxLength={EMPIRE_NAME_MAX}
            onChange={(e) => onChange({ empireName: e.target.value })}
            placeholder={namePlaceholder ?? t('start.empireNamePlaceholder')}
            className={TEXT_INPUT}
          />
        </div>

        <div>
          <span className={FIELD_LABEL}>{t('start.color')}</span>
          <div className="flex flex-wrap gap-2.5">
            {EMPIRE_COLORS.map((color, i) => {
              const taken = takenColors.includes(color) && color !== empireColor
              return (
                <Button
                  key={color}
                  aria-label={t('start.colorOption', { index: i + 1 })}
                  aria-pressed={color === empireColor}
                  disabled={taken}
                  onClick={() => onChange({ empireColor: color })}
                  className={cn('size-6 rounded-full ring-offset-2 ring-offset-slate-900 transition disabled:cursor-not-allowed disabled:opacity-20', color === empireColor ? 'ring-2 ring-white' : 'opacity-70 hover:opacity-100')}
                  style={{ backgroundColor: cssColor(color) }}
                />
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}
