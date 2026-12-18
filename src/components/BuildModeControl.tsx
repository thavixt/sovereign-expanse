import { useTranslation } from 'react-i18next'
import { AUTO_BUILD } from '../game/data/economy'
import { BUILD_MODES, type Planet } from '../game/types'
import { useGameStore } from '../store/gameStore'
import SegmentedControl from './ui/SegmentedControl'
import { isLocked } from '../game/campaign/campaign'

/** Who places a colony's buildings (in its planet view): the player, or the colony itself. */
export default function BuildModeControl({ planet }: { planet: Planet }) {
  const { t } = useTranslation()
  const { issue } = useGameStore.getState()
  // A campaign mission may not have brought build modes in yet.
  const locked = useGameStore((s) => (s.game ? isLocked(s.game, 'buildModes') : false))
  const colony = planet.colony!
  const mode = colony.buildMode ?? 'manual'
  if (locked) return null
  return (
    <div className="mb-3" role="group" aria-labelledby="build-mode-title" data-hint="build-mode">
      <p id="build-mode-title" className="mb-1 text-xs font-semibold tracking-wider text-slate-500 uppercase">
        {t('buildMode.title')}
      </p>
      <SegmentedControl
        value={mode}
        options={BUILD_MODES.map((m) => ({ value: m, label: t(`buildMode.${m}`) }))}
        onChange={(m) => issue({ type: 'setBuildMode', empireId: colony.owner, planetId: planet.id, mode: m })}
      />
      <p className="mt-1 text-xs text-slate-400">{t(`buildMode.hint.${mode}`, { count: AUTO_BUILD.defenseBatteries })}</p>
    </div>
  )
}
