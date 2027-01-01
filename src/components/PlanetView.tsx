import { usePanelGame } from '../store/panelGame'
import { DndContext, DragOverlay, MouseSensor, pointerWithin, TouchSensor, useSensor, useSensors, type DragEndEvent, type DragStartEvent } from '@dnd-kit/core'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { PLANET_BONUS, PLANET_COLORS } from '../game/data/planets'
import { maxDefense } from '../game/combat/combat'
import { atBuildingLimit, validateCommand } from '../game/commands'
import DevelopmentRow from './DevelopmentRow'
import { daysToSurrender, firingOn } from '../game/combat/bombard'
import MegaprojectLabel from './MegaprojectLabel'
import { BASE_MORALE } from '../game/data/morale'
import { SECESSION_DAYS, UNREST_MORALE } from '../game/data/unrest'
import { colonyReport, habitabilityFor, moraleOutput } from '../game/economy/economy'
import { isBesieged } from '../game/state'
import type { BuildingType, Command, PlanetId } from '../game/types'
import { cssColor, empireName, formatRate } from '../i18n/message'
import { useGameStore, useMe } from '../store/gameStore'
import BuildModeControl from './BuildModeControl'
import { orderDef } from '../game/economy/turrets'
import TaxRateControl from './TaxRateControl'
import BuildPalette, { type SurfaceTool } from './BuildPalette'
import CompactQueue from './CompactQueue'
import MerchantOfferCard from './MerchantOfferCard'
import PlanetNameEditor from './PlanetNameEditor'
import { followPointer } from './dragPointer'
import { ALLOYS_ICON, BUILDING_ICON, CREDITS_ICON, RESEARCH_ICON } from './icons'
import { rushControl } from './rush'
import ShipQueue from './ShipQueue'
import RallyHereDialog from './RallyHereDialog'
import ShipyardPanel from './ShipyardPanel'
import SurfaceGrid from './SurfaceGrid'
import CloseButton from './ui/CloseButton'
import Button from './ui/Button'
import { cn } from './ui/cn'

/** A planet's surface and, for the player's colonies, building and shipbuilding. */
/** The building a tool places (none for Demolish or no tool). */
const placingBuilding = (tool: SurfaceTool): BuildingType | null => (tool && tool !== 'demolish' && tool !== 'turret' ? tool : null)

export default function PlanetView({ planetId }: { planetId: PlanetId }) {
  const { t } = useTranslation()
  const game = usePanelGame()
  const me = useMe()
  const { openPlanet, issue } = useGameStore.getState()
  const [tool, setTool] = useState<SurfaceTool>(null)
  // The tool being dragged from the palette (shown under the pointer), if any.
  const [dragging, setDragging] = useState<SurfaceTool>(null)
  // The "Rally ships here" dialog is open.
  const [rallying, setRallying] = useState(false)
  // The last press started on the backdrop. A drag dropped outside the dialog ends with a click
  // on the backdrop too, which must not close the view.
  const pressedBackdrop = useRef(false)
  // A mouse drag starts after a few pixels, so a click still picks the tool; a finger has to
  // hold briefly, so swiping still scrolls the palette.
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 8 } }),
  )
  if (!game) return null

  const planet = game.planets[planetId]
  const colony = planet.colony
  const owner = colony ? game.empires[colony.owner] : null
  const mine = colony?.owner === me
  const offer = mine ? game.offers.find((o) => o.planetId === planetId && o.empireId === me) : undefined
  const report = colony ? colonyReport(game, planet) : null
  const buildable = planet.surface.filter((tile) => tile.terrain !== 'rough').length
  const shipyardTile = planet.surface.findIndex((tile) => tile.building === 'shipyard')
  // A building the colony already has as many of as it may (a second Shipyard) can't stay picked.
  const activeTool: SurfaceTool = tool && tool !== 'demolish' && tool !== 'turret' && atBuildingLimit(planet, tool) ? null : tool

  /** The order a tool gives on a tile (null: nothing to do, e.g. demolishing an empty tile). */
  const commandFor = (use: Exclude<SurfaceTool, null>, tile: number, corner?: number): Command | null => {
    if (use === 'turret') {
      // The corner clicked if it is free, else the first free one (a drop has no corner).
      const free = [corner ?? 0, 0, 1, 2, 3].find((c) => validateCommand(game, { type: 'buildTurret', empireId: me, planetId, tile, corner: c }) === null)
      return { type: 'buildTurret', empireId: me, planetId, tile, corner: free ?? corner ?? 0 }
    }
    if (use !== 'demolish') return { type: 'build', empireId: me, planetId, tile, building: use }
    return planet.surface[tile].building ? { type: 'demolish', empireId: me, planetId, tile } : null
  }
  const applyTool = (use: SurfaceTool, tile: number, corner?: number) => {
    const command = use && commandFor(use, tile, corner)
    if (command) issue(command)
  }
  const canDrop = (use: Exclude<SurfaceTool, null>, tile: number) => {
    const command = commandFor(use, tile)
    return command !== null && validateCommand(game, command) === null
  }
  const onDragStart = (e: DragStartEvent) => setDragging((e.active.data.current?.tool as SurfaceTool) ?? null)
  const onDragEnd = (e: DragEndEvent) => {
    setDragging(null)
    const dropped = e.active.data.current?.tool as SurfaceTool
    const tile = e.over?.data.current?.tile as number | undefined
    if (dropped && tile !== undefined) applyTool(dropped, tile)
  }

  const surrender = daysToSurrender(game, planet, firingOn(game, planet))
  const stat = 'flex justify-between gap-3 text-sm'

  return (
    <div
      className="pointer-events-auto fixed inset-x-0 bottom-0 top-(--top-bar-h) z-20 flex items-center justify-center bg-slate-950/70 pad-safe-4"
      onPointerDown={(e) => (pressedBackdrop.current = e.target === e.currentTarget)}
      onClick={() => pressedBackdrop.current && openPlanet(null)}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="planet-title"
        onClick={(e) => e.stopPropagation()}
        className="max-h-full w-full max-w-4xl xl:max-w-6xl overflow-y-auto rounded-2xl border border-slate-700 bg-slate-900 p-5 text-slate-200 shadow-2xl"
      >
        <header className="mb-4 flex items-start gap-3">
          <span className="mt-1 size-6 shrink-0 rounded-full" style={{ backgroundColor: cssColor(PLANET_COLORS[planet.type]) }} />
          <div className="flex-1">
            <PlanetNameEditor game={game} planet={planet} />
            <p className="text-sm text-slate-400">
              {t(`planetSize.${planet.size}`)} · {t(`planetType.${planet.type}`)}
              {planet.type !== 'gas' && !planet.ruin && ` · ${t('planet.habitability', { value: Math.round(habitabilityFor(planet.type, owner ?? game.empires[me]) * 100) })}`}
              {planet.type !== 'gas' && ` · ${t('planet.buildableTiles', { count: buildable })}`}
            </p>
            {PLANET_BONUS[planet.type] && (
              <p className="text-sm text-emerald-300">
                ✦ {t(`planetBonus.${PLANET_BONUS[planet.type]!.building}`, { type: t(`planetType.${planet.type}`), amount: PLANET_BONUS[planet.type]!.amount })}
              </p>
            )}
            <MegaprojectLabel game={game} planetId={planetId} />
            {surrender !== null && <p className="mt-0.5 text-sm font-semibold text-red-300">{t('planet.bombarded', { count: surrender })}</p>}
            {planet.ruin && <p className="mt-0.5 text-sm text-fuchsia-300">{t(`ruin.${planet.ruin}Hint`)}</p>}
            {owner && (
              <p className="mt-0.5 text-sm" style={{ color: cssColor(owner.color) }}>
                {empireName(t, owner)}
              </p>
            )}
          </div>
          {mine && !game.outcome && (
            <Button
              onClick={() => setRallying(true)}
              title={t('rally.buttonHint')}
              aria-haspopup="dialog"
              variant="outline" size="sm" className="shrink-0 text-xs"
            >
              {t('rally.button')}
            </Button>
          )}
          <CloseButton onClick={() => openPlanet(null)} label={t('system.close')} />
        </header>

        {/* Drops go to the tile under the pointer or finger, not the one the dragged label overlaps most. */}
        <DndContext
          sensors={sensors}
          collisionDetection={pointerWithin}
          onDragStart={onDragStart}
          onDragEnd={onDragEnd}
          onDragCancel={() => setDragging(null)}
        >
          {planet.surface.length === 0 ? (
            <p className="rounded-lg bg-slate-800/60 p-6 text-center text-sm text-slate-400">{planet.ruin === 'shattered' ? t('ruin.shatteredHint') : t('planet.noSurface')}</p>
          ) : (
            <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_20rem] xl:grid-cols-[minmax(0,1fr)_41rem]">
              <div className="space-y-4">
                <SurfaceGrid
                  planet={planet}
                  working={report?.working ?? null}
                  onTileClick={mine ? (tile, corner) => applyTool(activeTool, tile, corner) : undefined}
                  canDrop={mine ? canDrop : undefined}
                  placingBattery={mine && (activeTool === 'defenseBattery' || dragging === 'defenseBattery')}
                  placing={mine ? placingBuilding(dragging ?? activeTool) : null}
                  owner={owner ? { color: owner.color, species: owner.species } : undefined}
                  star={game.systems[planet.systemId].star}
                />
                {colony && mine && (
                  // Strategy and taxes, side by side over the colony's details.
                  <div className="-mb-1 grid gap-x-4 sm:grid-cols-2">
                    <BuildModeControl planet={planet} />
                    <TaxRateControl planet={planet} />
                  </div>
                )}
                {colony && report && owner && (
                  <div className="grid grid-cols-1 gap-x-6 gap-y-1 rounded-lg bg-slate-800/50 p-3 sm:grid-cols-2">
                    <div className={stat}>
                      <span className="text-slate-400">{t('planet.population')}</span>
                      <span className="tabular-nums">
                        {t('planet.populationValue', { pop: colony.population.toFixed(1), cap: Math.round(report.housing * 10) / 10 })}
                      </span>
                    </div>
                    <div className={stat}>
                      <span className="text-slate-400">{t('planet.workers')}</span>
                      <span className={cn('tabular-nums', report.workers < report.jobs && 'text-amber-300')}>
                        {t('planet.workersValue', { workers: report.workers, jobs: report.jobs })}
                      </span>
                    </div>
                    <div className={stat}>
                      <span className="text-slate-400">{t('planet.defense')}</span>
                      <span className={cn('tabular-nums', colony.defense <= 0 && 'text-red-300')}>
                        {t('planet.defenseValue', { value: Math.ceil(colony.defense), max: maxDefense(game, planet) })}
                      </span>
                    </div>
                    <DevelopmentRow planet={planet} editable={mine && !game.outcome} />
                    <details className="text-sm sm:col-span-2">
                      <summary className="flex cursor-pointer list-none justify-between gap-3">
                        <span className="text-slate-400">{t('planet.morale')} ▸</span>
                        <span className={cn('tabular-nums', report.morale < BASE_MORALE ? 'text-amber-300' : report.morale > BASE_MORALE ? 'text-emerald-300' : '')}>
                          {t('planet.moraleValue', { value: report.morale, output: Math.round((moraleOutput(report.morale) - 1) * 100) })}
                        </span>
                      </summary>
                      <ul className="mt-1 space-y-0.5 rounded-md bg-slate-800/50 px-2 py-1 text-xs">
                        <li className="flex justify-between text-slate-400">
                          <span>{t('morale.base')}</span>
                          <span className="tabular-nums">{BASE_MORALE}</span>
                        </li>
                        {report.moraleFactors.map((f) => (
                          <li key={f.reason} className="flex justify-between">
                            <span>{t(`morale.${f.reason}`)}</span>
                            <span className={cn('tabular-nums', f.points < 0 ? 'text-red-300' : 'text-emerald-300')}>{f.points > 0 ? `+${f.points}` : f.points}</span>
                          </li>
                        ))}
                      </ul>
                    </details>
                    {mine && colony.unrest > 0 && (
                      <p className={cn('text-sm sm:col-span-2', colony.unrest >= SECESSION_DAYS ? 'text-red-300' : 'text-amber-300')}>
                        {t(colony.unrest >= SECESSION_DAYS ? 'planet.unrestSecession' : 'planet.unrest', { count: colony.unrest, days: SECESSION_DAYS })}
                        <span className="block text-xs text-slate-400">{t('planet.unrestHint', { morale: UNREST_MORALE })}</span>
                      </p>
                    )}
                    {isBesieged(game, planet) && <p className="text-sm text-red-300 sm:col-span-2">{t('planet.besieged')}</p>}
                    <div className={cn(stat, 'sm:col-span-2')}>
                      <span className="text-slate-400">{t('planet.output')}</span>
                      <span className="flex gap-3 tabular-nums">
                        <span title={t('topBar.credits')}>
                          <span role="img" aria-label={t('topBar.credits')}>{CREDITS_ICON}</span> {formatRate(report.tax + report.credits - report.upkeep)}
                        </span>
                        <span title={t('topBar.alloys')}>
                          <span role="img" aria-label={t('topBar.alloys')}>{ALLOYS_ICON}</span> {formatRate(report.alloys)}
                        </span>
                        <span title={t('topBar.research')}>
                          <span className="text-violet-300">{RESEARCH_ICON}</span> {formatRate(report.research)}
                        </span>
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {colony && owner && (
                <div className="space-y-5 xl:grid xl:grid-cols-2 xl:items-start xl:gap-x-5 xl:space-y-0">
                  {offer && (
                    <section className="xl:col-span-2 xl:mb-5">
                      <h3 className="mb-2 text-xs font-semibold tracking-wider text-slate-500 uppercase">{t('merchant.inOrbit')}</h3>
                      <MerchantOfferCard offer={offer} />
                    </section>
                  )}
                  {/* Each column starts with its queue: construction over the build palette, ships over the shipyard. */}
                  <div className="space-y-4">
                    <section>
                      <h3 className="mb-2 text-xs font-semibold tracking-wider text-slate-500 uppercase">{t('planet.construction')}</h3>
                      <CompactQueue
                        items={colony.construction.map((o) => ({
                          icon: BUILDING_ICON[o.building],
                          name: t(`building.${o.building}`),
                          daysLeft: o.daysLeft,
                          progress: 1 - o.daysLeft / orderDef(o).days,
                        }))}
                        onCancel={mine ? (index) => issue({ type: 'cancelConstruction', empireId: me, planetId, index }) : undefined}
                        rush={mine ? rushControl(game, me, planet, 'construction') : undefined}
                      />
                    </section>
                    {mine ? (
                      <section>
                        <h3 className="mb-2 text-xs font-semibold tracking-wider text-slate-500 uppercase">{t('planet.build')}</h3>
                        <BuildPalette empire={owner} planet={planet} tool={activeTool} onToolChange={setTool} />
                      </section>
                    ) : (
                      <p className="text-sm text-slate-500">{t('planet.notYours')}</p>
                    )}
                  </div>
                  {shipyardTile >= 0 && report && (
                    <div className="space-y-4">
                      <ShipQueue planet={planet} editable={mine} />
                      <ShipyardPanel planet={planet} empire={owner} working={report.working[shipyardTile]} editable={mine} />
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
          {/* What is being dragged, under the pointer. */}
          <DragOverlay dropAnimation={null} modifiers={[followPointer]}>
            {dragging && (
              <span
                className={cn('flex items-center gap-1.5 rounded-lg border px-2 py-1 text-sm shadow-xl', dragging === 'demolish' ? 'border-red-400 bg-red-950/90 text-red-200' : 'border-sky-400 bg-slate-900/95')}
              >
                {dragging === 'demolish' ? t('planet.demolish') : <><span className="text-2xl">{BUILDING_ICON[dragging]}</span>{t(`building.${dragging}`)}</>}
              </span>
            )}
          </DragOverlay>
        </DndContext>
      </div>
      {rallying && <RallyHereDialog planetId={planetId} onClose={() => setRallying(false)} />}
    </div>
  )
}
