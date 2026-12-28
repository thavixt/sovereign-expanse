import { SPACE_TERRAIN } from '../game/data/galaxy'
import { usePanelGame } from '../store/panelGame'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { STAR_COLORS } from '../game/data/galaxy'
import { PLANET_COLORS } from '../game/data/planets'
import { maxDefense } from '../game/combat/combat'
import { fleetsAt, isBesieged } from '../game/state'
import type { SystemId } from '../game/types'
import { knowledgeOf } from '../game/galaxy/visibility'
import { cssColor, empireName, fleetLabel, planetName, systemName } from '../i18n/message'
import MegaprojectLabel from './MegaprojectLabel'
import RallyHereDialog from './RallyHereDialog'
import QuickShipOrder from './QuickShipOrder'
import RelationBadge from './RelationBadge'
import { useGameStore, useMe } from '../store/gameStore'
import { ownSelected, selectedIds } from '../store/selection'
import Kbd from './ui/Kbd'
import Button from './ui/Button'
import { cn } from './ui/cn'

const PLANET_DOT_SIZE = { small: 'size-3', medium: 'size-4', large: 'size-5' } as const

/** Numbers for the nebula and asteroid field texts. */
const TERRAIN_PARAMS = { nebula: SPACE_TERRAIN.nebulaSlowdown, asteroids: SPACE_TERRAIN.asteroidSlowdown, mines: SPACE_TERRAIN.asteroidMines }

export default function SystemPanel({ systemId }: { systemId: SystemId }) {
  const { t } = useTranslation()
  const game = usePanelGame()
  const me = useMe()
  const revealMap = useGameStore((s) => s.revealMap)
  const selectedFleetId = useGameStore((s) => s.selectedFleetId)
  const fleetGroup = useGameStore((s) => s.fleetGroup)
  const { selectSystem, selectFleet, toggleFleet, openPlanet, sendFleets } = useGameStore.getState()
  // The "Rally ships here" dialog is open.
  const [rallying, setRallying] = useState(false)
  if (!game) return null

  const system = game.systems[systemId]
  const player = game.empires[me]
  const knowledge = revealMap ? 'visible' : knowledgeOf(player, systemId)
  const known = knowledge !== 'unknown'
  // Other empires' fleets only while the system is in sensor range.
  const fleets = fleetsAt(game, systemId).filter((f) => f.owner === me || knowledge === 'visible')
  const selected = new Set(selectedIds({ selectedFleetId, fleetGroup }))
  // The player's selected fleets that aren't already here or on their way.
  // The player's colony here (where "Rally ships here" sends new ships).
  const ownColony = system.planetIds.map((pid) => game.planets[pid]).find((p) => p.colony?.owner === me)
  const sendable = ownSelected(game, { selectedFleetId, fleetGroup }, me).filter((f) => (f.path.at(-1) ?? f.systemId) !== systemId)
  // One place, one name: a system's only planet goes by the panel's title, so its card says what kind of world it is.
  const single = system.planetIds.length === 1

  return (
    <aside className="pointer-events-auto w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-slate-700/70 bg-slate-900/85 text-slate-200 shadow-xl">
      <header className="flex items-start gap-3 border-b border-slate-700/70 px-4 py-2">
        <span
          className="self-center size-4 shrink-0 rounded-full shadow-[0_0_12px_currentColor]"
          style={{ backgroundColor: known ? cssColor(STAR_COLORS[system.star]) : '#475569', color: known ? cssColor(STAR_COLORS[system.star]) : 'transparent' }}
        />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-lg font-semibold">{known ? systemName(game, system.id) : t('system.unknownName')}</h2>
          <p className="text-xs text-slate-400">
            {known && `${t(`star.${system.star}`)} · `}
            {t(`knowledge.${knowledge}`)}
            {known && ` · ${t('system.lanes', { count: system.neighbours.length })}`}
          </p>
          {/* A nebula or an asteroid field, and what it does. */}
          {known && system.terrain && (
            <p className={cn('mt-0.5 text-xs', system.terrain === 'nebula' ? 'text-violet-300' : 'text-stone-300')} title={t(`spaceTerrain.${system.terrain}Hint`, TERRAIN_PARAMS)}>
              {t(`spaceTerrain.${system.terrain}`)} · {t(`spaceTerrain.${system.terrain}Hint`, TERRAIN_PARAMS)}
            </p>
          )}
        </div>
        <Button onClick={() => selectSystem(null)} aria-label={t('system.close')} variant="ghost">
          ✕
        </Button>
      </header>

      {game.battles[systemId] && (knowledge === 'visible' || game.battles[systemId].sides.some((s) => s.empireId === me)) && (
        <p className="border-b border-red-500/30 bg-red-500/10 px-4 py-1.5 text-sm font-semibold text-red-300">⚔ {t('system.battle')}</p>
      )}

      {sendable.length > 0 && (
        <div className="border-b border-slate-700/70 p-2">
          <Button
            onClick={() => sendFleets(systemId)}
            title={t('system.sendFleetHint')}
            aria-keyshortcuts="F"
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-sky-600 px-3 py-2 text-sm font-semibold text-white hover:bg-sky-500"
          >
            {sendable.length === 1 ? t('system.sendFleet', { fleet: fleetLabel(t, sendable[0]) }) : t('system.sendFleets', { count: sendable.length })}
            <Kbd k="F" colors="border-sky-300/60 bg-sky-800/60 text-sky-100" />
          </Button>
        </div>
      )}

      {known ? (
        <div className="p-2">
          {!single && <h3 className="px-2 pt-1 pb-1.5 text-xs font-semibold tracking-wider text-slate-500 uppercase">{t('system.planets')}</h3>}
          <ul>
            {system.planetIds.map((pid) => {
              const planet = game.planets[pid]
              const colony = knowledge === 'visible' ? planet.colony : null
              const owner = colony ? game.empires[colony.owner] : null
              return (
                <li key={pid}>
                  <Button
                    onClick={() => openPlanet(pid)}
                    data-hint="system-planet"
                    title={t('system.openPlanetHint')}
                    aria-keyshortcuts={pid === system.planetIds[0] ? 'P' : undefined}
                    className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-slate-800"
                  >
                    <span className="flex w-5 justify-center">
                      <span className={cn(PLANET_DOT_SIZE[planet.size], 'rounded-full')} style={{ backgroundColor: cssColor(PLANET_COLORS[planet.type]) }} />
                    </span>
                    <span className="min-w-0 flex-1">
                      {single ? (
                        <>
                          <span className="block truncate text-sm font-medium">{t(`planetType.${planet.type}`)}</span>
                          <span className="block text-xs text-slate-400">{t(`planetSize.${planet.size}`)}</span>
                        </>
                      ) : (
                        <>
                          <span className="block truncate text-sm font-medium">{planetName(game, planet)}</span>
                          <span className="block text-xs text-slate-400">
                            {t(`planetSize.${planet.size}`)} · {t(`planetType.${planet.type}`)}
                          </span>
                        </>
                      )}
                      <MegaprojectLabel game={game} planetId={pid} />
                    </span>
                    {owner && colony ? (
                      <span className="text-right text-xs">
                        <span className="block font-medium" style={{ color: cssColor(owner.color) }}>
                          {t('system.colonyOf', { empire: empireName(t, owner) })}
                          <RelationBadge empireId={owner.id} />
                        </span>
                        <span className="block text-slate-400">{t('system.population', { value: colony.population.toFixed(1) })}</span>
                        {colony.owner === me && colony.buildMode && colony.buildMode !== 'manual' && (
                          <span className="block text-sky-300">{t('buildMode.tag', { mode: t(`buildMode.${colony.buildMode}`) })}</span>
                        )}
                        {isBesieged(game, planet) ? (
                          <span className="block font-semibold text-red-300">{t('system.besieged')}</span>
                        ) : (
                          <span className="block text-slate-500 tabular-nums">
                            {t('system.defense', { value: Math.ceil(colony.defense), max: maxDefense(game, planet) })}
                          </span>
                        )}
                      </span>
                    ) : (
                      <span className={cn('text-xs', planet.ruin ? 'text-fuchsia-300' : 'text-slate-500')}>
                        {planet.ruin ? t(`ruin.${planet.ruin}`) : planet.type === 'gas' ? t('system.uninhabitable') : t('system.uncolonised')}
                      </span>
                    )}
                    {pid === system.planetIds[0] && <Kbd k="P" className="self-start" />}
                  </Button>
                </li>
              )
            })}
          </ul>
          {ownColony && !game.outcome && ownColony.surface.some((tile) => tile.building === 'shipyard') && (
            <QuickShipOrder planet={ownColony} empire={game.empires[me]} className="mx-2 mt-1.5" />
          )}
          {ownColony && !game.outcome && (
            <Button
              onClick={() => setRallying(true)}
              title={t('rally.buttonHint')}
              aria-haspopup="dialog"
              variant="outline" size="sm" className="mx-2 mt-2 py-1 text-xs"
            >
              {t('rally.button')}
            </Button>
          )}
          {rallying && ownColony && <RallyHereDialog planetId={ownColony.id} onClose={() => setRallying(false)} />}
          {fleets.length > 0 && (
            <>
              <h3 className="px-2 pt-3 pb-1.5 text-xs font-semibold tracking-wider text-slate-500 uppercase">{t('system.fleets')}</h3>
              <ul>
                {fleets.map((fleet) => (
                  <li key={fleet.id}>
                    <Button
                      onClick={(e) => (e.shiftKey ? toggleFleet(fleet.id) : selectFleet(fleet.id))}
                      aria-pressed={selected.has(fleet.id)}
                      className={cn('flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-slate-800', selected.has(fleet.id) && 'bg-slate-800')}
                    >
                      <span className="ml-1.5 size-2.5 rotate-45 rounded-sm" style={{ backgroundColor: cssColor(game.empires[fleet.owner].color) }} />
                      <span className="flex-1">{fleetLabel(t, fleet)}</span>
                      {fleet.owner !== me && (
                        <span className="text-xs" style={{ color: cssColor(game.empires[fleet.owner].color) }}>
                          {t('system.fleetOf', { empire: empireName(t, game.empires[fleet.owner]) })}
                          <RelationBadge empireId={fleet.owner} />
                        </span>
                      )}
                    </Button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      ) : (
        <p className="p-4 text-sm text-slate-400">{t('system.unknownHint')}</p>
      )}
    </aside>
  )
}
