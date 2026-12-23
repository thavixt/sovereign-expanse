import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { hopDistances } from '../game/galaxy/graph'
import { coloniesOf } from '../game/state'
import type { Command, PlanetId, SystemId } from '../game/types'
import { planetName } from '../i18n/message'
import { useGameStore, useMe } from '../store/gameStore'
import CloseButton from './ui/CloseButton'
import Button from './ui/Button'
import clsx from 'clsx'

/** Shipyards this many lanes away or nearer start ticked; farther ones likely serve another front. */
const NEAR_LANES = 6

/**
 * "Rally ships here": makes one colony the rally point of several of the player's shipyards at
 * once, by giving each the ordinary setRallyPoint order. Lists every other colony with a
 * Shipyard, nearest first, with its current rally point; the near ones start ticked (or all,
 * if none is near). Rallying ships here also keeps this colony's own new ships here: a rally point
 * of its own is cleared.
 */
export default function RallyHereDialog({ planetId, onClose }: { planetId: PlanetId; onClose: () => void }) {
  const { t } = useTranslation()
  const game = useGameStore((s) => s.game)
  const me = useMe()
  const { issueAll } = useGameStore.getState()
  const target = game?.planets[planetId]
  const hops = game && target ? hopDistances(game.systems, target.systemId) : new Map<SystemId, number>()
  const shipyards = game && target
    ? coloniesOf(game, me)
        .filter((p) => p.systemId !== target.systemId && p.surface.some((tile) => tile.building === 'shipyard'))
        .sort((a, b) => (hops.get(a.systemId) ?? Infinity) - (hops.get(b.systemId) ?? Infinity) || a.id.localeCompare(b.id))
    : []
  // The near ones start ticked (all of them if none is near).
  const [ticked, setTicked] = useState(() => {
    const near = shipyards.filter((p) => (hops.get(p.systemId) ?? Infinity) <= NEAR_LANES)
    return new Set((near.length > 0 ? near : shipyards).map((p) => p.id))
  })

  // Space closes this dialog only (unless the menu is open over it), as it does every panel.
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

  if (!game || !target) return null
  const chosen = shipyards.filter((p) => ticked.has(p.id))
  // Where this colony's own shipyard sends its new ships, if anywhere: they stay here once it is a rally point.
  const ownRally = target.colony?.rallyPoint ?? null
  const toggle = (id: PlanetId) => {
    const next = new Set(ticked)
    if (!next.delete(id)) next.add(id)
    setTicked(next)
  }
  const give = (rally: PlanetId | null) => {
    const orders: Command[] = chosen.map((p) => ({ type: 'setRallyPoint', empireId: me, planetId: p.id, target: rally }))
    if (rally === planetId && ownRally) orders.push({ type: 'setRallyPoint', empireId: me, planetId, target: null })
    if (issueAll(orders)) onClose()
  }
  const button = 'rounded-lg border px-3 py-1.5 text-sm transition disabled:opacity-40'

  return (
    <div className="pointer-events-auto fixed inset-x-0 bottom-0 top-(--top-bar-h) z-30 flex items-center justify-center bg-slate-950/70 pad-safe-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="rally-title"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-full w-full max-w-md flex-col rounded-2xl border border-slate-700 bg-slate-900 text-slate-200 shadow-2xl"
      >
        <header className="flex items-start gap-3 border-b border-slate-700/70 px-5 py-4">
          <div className="flex-1">
            <h2 id="rally-title" className="text-lg font-semibold">
              {t('rally.title', { planet: planetName(game, target) })}
            </h2>
            <p className="text-xs text-slate-400">{t('rally.hint')}</p>
          </div>
          <CloseButton onClick={onClose} label={t('rally.close')} />
        </header>
        {shipyards.length === 0 ? (
          <p className="px-5 py-4 text-sm text-slate-400">{t('rally.noShipyards')}</p>
        ) : (
          <>
            <label className="flex items-center gap-3 border-b border-slate-800 px-5 py-2 text-sm text-slate-300">
              <input
                type="checkbox"
                className="size-4 accent-sky-500"
                checked={chosen.length === shipyards.length}
                ref={(el) => {
                  if (el) el.indeterminate = chosen.length > 0 && chosen.length < shipyards.length
                }}
                onChange={() => setTicked(new Set(chosen.length === shipyards.length ? [] : shipyards.map((p) => p.id)))}
              />
              {t('rally.all')}
            </label>
            <ul className="min-h-0 flex-1 overflow-y-auto px-3 py-2">
              {shipyards.map((p) => {
                const rally = p.colony!.rallyPoint
                const lanes = hops.get(p.systemId)
                return (
                  <li key={p.id}>
                    <label className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-1.5 text-sm hover:bg-slate-800">
                      <input type="checkbox" className="size-4 accent-sky-500" checked={ticked.has(p.id)} onChange={() => toggle(p.id)} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate">{planetName(game, p)}</span>
                        <span className="block text-xs text-slate-500">
                          {rally === planetId ? t('rally.already') : rally ? t('rally.now', { planet: planetName(game, game.planets[rally]) }) : t('rally.stays')}
                        </span>
                      </span>
                      {lanes !== undefined && <span className="text-xs text-slate-400 tabular-nums">{t('rally.lanes', { count: lanes })}</span>}
                    </label>
                  </li>
                )
              })}
            </ul>
          </>
        )}
        {ownRally && (
          <p className="border-t border-slate-800 px-5 py-2 text-xs text-amber-200/90">
            {t('rally.keepOwn', { planet: planetName(game, target), other: planetName(game, game.planets[ownRally]) })}
          </p>
        )}
        <footer className="flex flex-wrap justify-end gap-2 border-t border-slate-700/70 px-5 py-3">
          <Button onClick={() => give(null)} disabled={chosen.length === 0} className={clsx(button, 'border-slate-600 text-slate-300 enabled:hover:border-slate-400')}>
            {t('rally.clear')}
          </Button>
          <Button onClick={() => give(planetId)} disabled={chosen.length === 0 && !ownRally} className={clsx(button, 'border-sky-500 bg-sky-500 font-semibold text-slate-950 enabled:hover:bg-sky-400')}>
            {t('rally.set', { count: chosen.length })}
          </Button>
        </footer>
      </div>
    </div>
  )
}
