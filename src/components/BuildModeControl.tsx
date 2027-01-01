import { useTranslation } from 'react-i18next'
import { AUTO_BUILD } from '../game/data/economy'
import { BUILD_MODES, type BuildMode, type Planet } from '../game/types'
import { useGameStore } from '../store/gameStore'
import Select from './ui/Select'
import { isLocked } from '../game/campaign/campaign'

/** A colony's strategy (in its planet view): who places its buildings, the player or the colony itself. */
export default function BuildModeControl({ planet }: { planet: Planet }) {
  const { t } = useTranslation()
  const { issue } = useGameStore.getState()
  // A campaign mission may not have brought build modes in yet.
  const locked = useGameStore((s) => (s.game ? isLocked(s.game, 'buildModes') : false))
  const colony = planet.colony!
  const mode = colony.buildMode ?? 'manual'
  if (locked) return null
  return (
    <div className="mb-3" data-hint="build-mode">
      <label htmlFor="build-mode" className="mb-1 block text-xs font-semibold tracking-wider text-slate-500 uppercase">
        {t('buildMode.title')}
      </label>
      <Select
        id="build-mode"
        block
        value={mode}
        onChange={(e) => issue({ type: 'setBuildMode', empireId: colony.owner, planetId: planet.id, mode: e.target.value as BuildMode })}
      >
        {BUILD_MODES.map((m) => (
          <option key={m} value={m}>
            {t(`buildMode.${m}`)}
          </option>
        ))}
      </Select>
      <p className="mt-1 text-xs text-slate-400">{t(`buildMode.hint.${mode}`, { count: AUTO_BUILD.defenseBatteries })}</p>
    </div>
  )
}
