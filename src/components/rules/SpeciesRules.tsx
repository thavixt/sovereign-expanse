import { useTranslation } from 'react-i18next'
import { SPECIES, SPECIES_IDS } from '../../game/data/species'
import { PLANET_TYPES } from '../../game/types'
import SpeciesCard from '../SpeciesCard'
import { SPECIES_TECH_COSTS, SPECIES_TECHS } from '../../game/data/techs'
import { TECH_EFFECT_PARAMS } from '../research/techText'
import SpeciesPreview from '../SpeciesPreview'
import { DEFAULT_EMPIRE_COLOR } from '../../game/data/empires'
import RulesSection from './RulesSection'
import { speciesLabel } from '../speciesText'
import { cn } from '../ui/cn'

/** The ships are shown in the start screen's first colour. */
const PREVIEW_COLOR = DEFAULT_EMPIRE_COLOR
const LIVABLE = PLANET_TYPES.filter((type) => type !== 'gas')

/** How to play → Species: each species with its trait, and their habitability side by side (from the data). */
export default function SpeciesRules() {
  const { t } = useTranslation()
  return (
    <div className="space-y-6">
      <RulesSection title={t('rules.species.introTitle')}>
        <p>{t('rules.species.intro')}</p>
      </RulesSection>
      <RulesSection title={t('rules.species.listTitle')}>
        <ul className="space-y-3">
          {SPECIES_IDS.map((id) => (
            <li key={id} className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <div className="min-w-60 flex-1">
                <SpeciesCard species={id} />
              </div>
              <SpeciesPreview species={id} color={PREVIEW_COLOR} />
            </li>
          ))}
        </ul>
      </RulesSection>
      <RulesSection title={t('rules.species.techsTitle')}>
        <p>{t('rules.species.techs', { early: SPECIES_TECH_COSTS[0], late: SPECIES_TECH_COSTS[1] })}</p>
        <ul className="space-y-2">
          {SPECIES_IDS.map((id) => (
            <li key={id}>
              <span className="font-medium text-slate-100">{speciesLabel(t, id)}:</span>{' '}
              {SPECIES_TECHS[id].map((tech, i) => (
                <span key={tech}>
                  {i > 0 && ' · '}
                  <span className="text-amber-200">{t(`tech.${tech}`)}</span> <span className="text-slate-400">{t(`techEffect.${tech}`, TECH_EFFECT_PARAMS[tech])}</span>
                </span>
              ))}
            </li>
          ))}
        </ul>
      </RulesSection>
      <RulesSection title={t('rules.species.habitabilityTitle')}>
        <p>{t('rules.species.habitability')}</p>
        <table className="w-full text-left text-sm tabular-nums">
          <thead className="text-xs text-slate-500">
            <tr>
              <th className="py-1 pr-3 font-medium">{t('species.label')}</th>
              {LIVABLE.map((type) => (
                <th key={type} className="py-1 pr-3 text-right font-medium">
                  {t(`planetType.${type}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {SPECIES_IDS.map((id) => (
              <tr key={id} className="border-t border-slate-800">
                <td className="py-1.5 pr-3 text-slate-200">{speciesLabel(t, id)}</td>
                {LIVABLE.map((type) => (
                  <td key={type} className={cn('py-1.5 pr-3 text-right', type === SPECIES[id].homeworld ? 'font-semibold text-amber-200' : 'text-slate-400')}>
                    {Math.round(SPECIES[id].habitability[type] * 100)}%
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </RulesSection>
    </div>
  )
}
