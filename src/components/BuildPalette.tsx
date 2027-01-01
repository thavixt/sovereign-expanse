import { useTranslation } from 'react-i18next'
import { ADJACENCY, BUILDING_OUTPUT, BUILDINGS, TURRET } from '../game/data/buildings'
import { priceFor } from '../game/economy/money'
import { modifiersOf } from '../game/economy/modifiers'
import { BUILDING_TYPES, type BuildingType, type Empire, type Planet } from '../game/types'
import { atBuildingLimit } from '../game/commands'
import { BUILDING_ICON } from './icons'
import Cost from './ui/Cost'
import DraggableTool from './DraggableTool'
import { isLocked } from '../game/campaign/campaign'
import { useGameStore } from '../store/gameStore'
import { cn } from './ui/cn'

/** What a click on a tile (or a drop on one) does: place a building, a defense turret at a building's corner, or demolish one. */
export type SurfaceTool = BuildingType | 'turret' | 'demolish' | null

/** Effect numbers for the empire, its techs included (e.g. Efficient Mining raises Mines). */
function effectParams(empire: Empire): Record<BuildingType, Record<string, number>> {
  const mods = modifiersOf(empire)
  return {
    habitatDome: { value: BUILDING_OUTPUT.habitatDomeHousing + mods.domeBonus },
    mine: { value: BUILDING_OUTPUT.mineAlloys + mods.mineBonus, ore: BUILDING_OUTPUT.mineAlloysOnOre + mods.mineBonus },
    tradeHub: { value: BUILDING_OUTPUT.tradeHubCredits + mods.tradeBonus },
    researchLab: { value: BUILDING_OUTPUT.researchLabResearch },
    shipyard: {},
    defenseBattery: { value: BUILDING_OUTPUT.defenseBatteryDefense * mods.defenseMultiplier },
  }
}

interface Props {
  empire: Empire
  /** The colony it builds on (a building it already has as many of as it may is disabled). */
  planet: Planet
  tool: SurfaceTool
  onToolChange: (tool: SurfaceTool) => void
}

export default function BuildPalette({ empire, planet, tool, onToolChange }: Props) {
  const { t } = useTranslation()
  const params = effectParams(empire)
  // A campaign mission may not have brought research in yet.
  const researchLocked = useGameStore((s) => (s.game ? isLocked(s.game, 'research') : false))
  return (
    <div>
      <DraggableTool
        tool="demolish"
        selected={tool === 'demolish'}
        onClick={() => onToolChange(tool === 'demolish' ? null : 'demolish')}
        className={cn('mb-2 w-full cursor-grab rounded-lg border px-2.5 py-1.5 text-sm transition', tool === 'demolish' ? 'border-red-400 bg-red-500/15 text-red-200' : 'border-slate-700 text-slate-400 hover:border-red-400/60 hover:text-red-200')}
      >
        {t('planet.demolish')}
      </DraggableTool>
      <ul className="space-y-1">
        {BUILDING_TYPES.filter((b) => b !== 'researchLab' || !researchLocked).map((b) => {
          const def = BUILDINGS[b]
          const selected = tool === b
          const adjacency = ADJACENCY[b]
          const full = atBuildingLimit(planet, b)
          return (
            <li key={b} data-hint={b === 'mine' ? 'build-mine' : b === 'habitatDome' ? 'build-dome' : b === 'researchLab' ? 'build-lab' : b === 'defenseBattery' ? 'build-battery' : undefined}>
              <DraggableTool
                tool={b}
                selected={selected}
                disabled={full}
                title={full ? t('error.maxPerColony', { building: t(`building.${b}`) }) : undefined}
                onClick={() => onToolChange(selected ? null : b)}
                className={cn('flex w-full cursor-grab items-center gap-2.5 rounded-lg border px-2.5 py-1.5 text-left transition', full ? 'cursor-not-allowed opacity-45' : selected ? 'border-sky-400 bg-sky-500/15' : 'border-slate-700 hover:border-slate-500')}
              >
                <span className="text-xl">{BUILDING_ICON[b]}</span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="text-sm font-medium">{t(`building.${b}`)}</span>
                    <Cost {...priceFor(empire, def)} days={def.days} have={empire} />
                  </span>
                  <span className="block text-xs text-slate-400">{t(`planet.effect.${b}`, params[b])}</span>
                  {adjacency && (
                    <span className="block text-xs text-amber-300/80">
                      ✦ {t('planet.adjacencyRule', { bonus: adjacency.bonus, next: t(`building.${adjacency.next}`) })}
                    </span>
                  )}
                </span>
              </DraggableTool>
            </li>
          )
        })}
      </ul>
      {empire.techs.includes('defenseTurrets') && (
        <DraggableTool
          tool="turret"
          selected={tool === 'turret'}
          onClick={() => onToolChange(tool === 'turret' ? null : 'turret')}
          className={cn('mt-1 flex w-full cursor-grab items-center gap-2.5 rounded-lg border px-2.5 py-1.5 text-left transition', tool === 'turret' ? 'border-sky-400 bg-sky-500/15' : 'border-slate-700 hover:border-slate-500')}
        >
          <span className="text-xl">{BUILDING_ICON.turret}</span>
          <span className="min-w-0 flex-1">
            <span className="flex items-baseline justify-between gap-2">
              <span className="text-sm font-medium">{t('building.turret')}</span>
              <Cost {...priceFor(empire, TURRET)} days={TURRET.days} have={empire} />
            </span>
            <span className="block text-xs text-slate-400">{t('planet.effect.turret', { max: TURRET.corners })}</span>
          </span>
        </DraggableTool>
      )}
      <p className="mt-2 text-xs text-slate-500">{tool === 'demolish' ? t('planet.pickDemolish') : tool === 'turret' ? t('planet.pickTurret') : t('planet.pickBuilding')}</p>
    </div>
  )
}
