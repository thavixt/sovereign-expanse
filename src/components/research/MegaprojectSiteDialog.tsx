import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { validateCommand } from '../../game/commands'
import { MEGAPROJECTS, type MegaprojectId } from '../../game/data/megaprojects'
import { priceFor } from '../../game/economy/money'
import { coloniesOf } from '../../game/state'
import type { GameState, PlanetId, SystemId } from '../../game/types'
import { planetName } from '../../i18n/message'
import { useGameStore } from '../../store/gameStore'
import { sortByKey } from '../../utils'
import { MEGAPROJECT_ICON } from '../icons'
import Cost from '../ui/Cost'
import SystemPickMap from '../ui/SystemPickMap'

/**
 * Where to build a megaproject: a small map of the known galaxy with the colonies that can host
 * it (a Research Lab, not besieged, no project yet) to click, the same as a list, and Start.
 * The amber diamonds are the megaprojects already on the map.
 */
export default function MegaprojectSiteDialog({ game, project, onClose }: { game: GameState; project: MegaprojectId; onClose: () => void }) {
  const { t } = useTranslation()
  const revealMap = useGameStore((s) => s.revealMap)
  const { issue } = useGameStore.getState()
  const me = game.playerId
  const empire = game.empires[me]
  const start = (planetId: PlanetId) => ({ type: 'startMegaproject', empireId: me, project, planetId }) as const
  const home = empire.homeSystemId
  // The capital first, then by name.
  const planets = sortByKey(
    coloniesOf(game, me)
      .filter((p) => validateCommand(game, start(p.id)) === null)
      .map((planet) => ({ planet, name: `${planet.systemId === home ? 0 : 1}${planetName(game, planet)}` })),
    'name',
  ).map((p) => p.planet)
  const [chosen, setChosen] = useState<PlanetId | null>(planets[0]?.id ?? null)
  const selected = chosen ? game.planets[chosen] : null

  // Space closes this dialog only, not the research panel under it (unless the menu is open over it).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || useGameStore.getState().optionsOpen) return
      e.preventDefault()
      e.stopImmediatePropagation()
      onClose()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose])

  const known = (id: SystemId) => revealMap || Boolean(empire.knowledge[id])
  const pickable = new Set(planets.map((p) => p.systemId))
  const sites = new Set(game.megaprojects.map((m) => game.planets[m.planetId].systemId))
  const pickSystem = (id: SystemId) => {
    const planet = planets.find((p) => p.systemId === id)
    if (planet) setChosen(planet.id)
  }
  const confirm = () => {
    if (chosen && issue(start(chosen))) onClose()
  }

  return (
    <div className="pointer-events-auto fixed inset-x-0 bottom-0 top-(--top-bar-h) z-30 flex items-center justify-center bg-slate-950/70 pad-safe-0 sm:pad-safe-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="site-title"
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full flex-col overflow-hidden border-slate-700 bg-slate-900 text-slate-200 shadow-2xl sm:h-auto sm:max-h-[90dvh] sm:max-w-4xl sm:rounded-2xl sm:border"
      >
        <header className="flex items-start gap-3 border-b border-slate-700/70 px-5 py-4">
          <div className="flex-1">
            <h2 id="site-title" className="text-xl font-semibold text-amber-300">
              <span aria-hidden="true">{MEGAPROJECT_ICON}</span> {t('megaprojects.siteTitle', { project: t(`megaproject.${project}`) })}
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              <Cost {...priceFor(empire, MEGAPROJECTS[project])} have={empire} /> · {t('megaprojects.points', { points: MEGAPROJECTS[project].cost })}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label={t('megaprojects.close')} className="text-slate-500 hover:text-white">
            ✕
          </button>
        </header>

        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-5 md:flex-row">
          <SystemPickMap
            game={game}
            known={known}
            pickable={pickable}
            selected={selected?.systemId ?? null}
            onPick={pickSystem}
            label={t('megaprojects.siteMap')}
            marked={sites}
            ringColor="#fbbf24"
          />
          <div className="flex flex-col gap-3 md:w-72">
            {planets.length === 0 ? (
              <p className="text-sm text-slate-400">{t('megaprojects.noPlanet')}</p>
            ) : (
              <ul className="max-h-72 space-y-1 overflow-y-auto">
                {planets.map((p) => (
                  <li key={p.id}>
                    <button
                      type="button"
                      onClick={() => setChosen(p.id)}
                      aria-pressed={chosen === p.id}
                      className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-slate-800 ${chosen === p.id ? 'bg-slate-800 ring-1 ring-amber-400' : ''}`}
                    >
                      <span className="flex-1">{planetName(game, p)}</span>
                      {p.systemId === home && <span className="text-xs text-slate-400">{t('megaprojects.capital')}</span>}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <p className="text-xs text-slate-400">{t('megaprojects.siteHint')}</p>
            <button
              type="button"
              disabled={!selected}
              onClick={confirm}
              className="rounded-md bg-amber-500 px-3 py-2 text-sm font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-40"
            >
              {selected ? t('megaprojects.startOn', { planet: planetName(game, selected) }) : t('megaprojects.pickPlanet')}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
