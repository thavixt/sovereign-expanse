import { useTranslation } from 'react-i18next'
import { taxRateOf } from '../game/economy/taxes'
import { TAX_LEVELS, type Planet, type TaxRate } from '../game/types'
import { useGameStore } from '../store/gameStore'
import { taxRateHint } from './taxText'
import Select from './ui/Select'

/** A colony's tax rate (in its planet view): festivals to harsh, trading morale for credits. */
export default function TaxRateControl({ planet }: { planet: Planet }) {
  const { t } = useTranslation()
  const { issue } = useGameStore.getState()
  const colony = planet.colony!
  const rate = taxRateOf(planet)
  return (
    <div className="mb-3">
      <label htmlFor="tax-rate" className="mb-1 block text-xs font-semibold tracking-wider text-slate-500 uppercase">
        {t('tax.title')}
      </label>
      <Select
        id="tax-rate"
        block
        value={rate}
        onChange={(e) => issue({ type: 'setTaxRate', empireId: colony.owner, planetId: planet.id, rate: e.target.value as TaxRate })}
      >
        {TAX_LEVELS.map((r) => (
          <option key={r} value={r}>
            {t(`tax.${r}`)}
          </option>
        ))}
      </Select>
      <p className="mt-1 text-xs text-slate-400">{taxRateHint(t, rate, colony.population)}</p>
    </div>
  )
}
