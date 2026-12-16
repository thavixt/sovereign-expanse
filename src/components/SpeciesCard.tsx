import { useTranslation } from 'react-i18next'
import type { SpeciesId } from '../game/data/species'
import { speciesLabel, traitParams, useThrives } from './speciesText'

/** A species in short: what it is, where it thrives, and its trait's bonus and drawback. */
export default function SpeciesCard({ species }: { species: SpeciesId }) {
  const { t } = useTranslation()
  const params = traitParams(species)
  const thrives = useThrives(species)
  return (
    <div className="space-y-1 text-sm min-h-28 flex flex-col gap-2">
      <p className="text-slate-300">
        <span className="font-semibold text-slate-100">{speciesLabel(t, species)}</span> · {t(`species.tagline.${species}`)} · {thrives}
      </p>
      <p className="text-slate-400 flex flex-col">
        <span className="text-amber-200 font-medium">{t(`species.trait.${species}`)}:</span>
        <span className="text-emerald-300">+ {t(`species.bonus.${species}`, params)}</span>
        <span className="text-red-300">− {t(`species.drawback.${species}`, params)}</span>
      </p>
    </div>
  )
}
