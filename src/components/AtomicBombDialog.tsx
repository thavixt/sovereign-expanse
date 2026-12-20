import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { PlanetId, SystemId } from '../game/types'
import { cssColor, empireName, planetName } from '../i18n/message'
import { useGameStore } from '../store/gameStore'
import { sortByKey } from '../utils'
import SystemPickMap from './ui/SystemPickMap'
import CloseButton from './ui/CloseButton'

/**
 * Picks a target for an atomic bomb: a small map of the systems the player knows, with the
 * known enemy colonies to click, and the same colonies as a list. A second click confirms.
 */
export default function AtomicBombDialog() {
  const { t } = useTranslation()
  const game = useGameStore((s) => s.game)
  const revealMap = useGameStore((s) => s.revealMap)
  const { setBombTargetingOpen, issue } = useGameStore.getState()
  const [target, setTarget] = useState<PlanetId | null>(null)
  if (!game) return null

  const empire = game.empires[game.playerId]
  const close = () => setBombTargetingOpen(false)
  const known = (id: SystemId) => revealMap || Boolean(empire.knowledge[id])
  const enemyColonies = Object.values(game.planets).filter((p) => p.colony && p.colony.owner !== game.playerId && known(p.systemId))
  const targets = sortByKey(
    enemyColonies.map((planet) => ({ planet, name: planetName(game, planet) })),
    'name',
  ).map((t) => t.planet)
  const targetSystems = new Set(targets.map((p) => p.systemId))

  const pickSystem = (id: SystemId) => {
    const first = targets.find((p) => p.systemId === id)
    if (first) setTarget(first.id)
  }
  const fire = () => {
    if (target && issue({ type: 'dropAtomicBomb', empireId: game.playerId, planetId: target })) {
      // Close, and show the blast on the map (render/effectLayer.ts).
      const systemId = game.planets[target].systemId
      setTarget(null)
      close()
      const store = useGameStore.getState()
      store.setResearchOpen(false)
      store.focusSystem(systemId)
    }
  }
  const selected = target ? game.planets[target] : null

  return (
    <div className="pointer-events-auto fixed inset-x-0 bottom-(--goal-tracker-h) top-(--top-bar-h) z-30 flex items-center justify-center bg-slate-950/70 pad-safe-0 sm:pad-safe-4" onClick={close}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="bomb-title"
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full flex-col overflow-hidden border-slate-700 bg-slate-900 text-slate-200 shadow-2xl sm:h-auto sm:max-h-[90dvh] sm:max-w-4xl sm:rounded-2xl sm:border"
      >
        <header className="flex items-start gap-3 border-b border-slate-700/70 px-5 py-4">
          <div className="flex-1">
            <h2 id="bomb-title" className="text-xl font-semibold">
              ☢ {t('bomb.title')}
            </h2>
            <p className="text-sm text-slate-400">{t('bomb.left', { count: empire.atomicBombs })}</p>
          </div>
          <CloseButton onClick={close} label={t('bomb.close')} />
        </header>

        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-5 md:flex-row">
          <SystemPickMap
            game={game}
            known={known}
            pickable={targetSystems}
            selected={selected?.systemId ?? null}
            onPick={pickSystem}
            label={t('bomb.map')}
          />

          <div className="flex flex-col gap-3 md:w-72">
            {targets.length === 0 ? (
              <p className="text-sm text-slate-400">{t('bomb.noTargets')}</p>
            ) : (
              <ul className="max-h-72 space-y-1 overflow-y-auto">
                {targets.map((p) => (
                  <li key={p.id}>
                    <button
                      type="button"
                      onClick={() => setTarget(p.id)}
                      className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-slate-800 ${target === p.id ? 'bg-slate-800 ring-1 ring-amber-400' : ''}`}
                    >
                      <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: cssColor(game.empires[p.colony!.owner].color) }} />
                      <span className="flex-1">{planetName(game, p)}</span>
                      <span className="text-xs text-slate-400">{empireName(t, game.empires[p.colony!.owner])}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <p className="text-xs text-slate-400">{t('bomb.hint')}</p>
            <button
              type="button"
              disabled={!selected || empire.atomicBombs <= 0 || Boolean(game.outcome)}
              onClick={fire}
              className="rounded-md bg-red-700 px-3 py-2 text-sm font-semibold text-white hover:bg-red-600 disabled:opacity-40"
            >
              {selected ? t('bomb.drop', { planet: planetName(game, selected) }) : t('bomb.pick')}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
