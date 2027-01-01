import { usePanelGame } from '../store/panelGame'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { isLocked } from '../game/campaign/campaign'
import { maxDefense } from '../game/combat/combat'
import { colonyReport } from '../game/economy/economy'
import { developmentOf } from '../game/economy/development'
import { taxRateOf } from '../game/economy/taxes'
import { taxRateHint } from './taxText'
import { DEVELOPMENT } from '../game/data/economy'
import { coloniesOf, isBesieged } from '../game/state'
import { BUILD_MODES, TAX_LEVELS, type BuildMode, type Command, type Planet, type PlanetId, type TaxRate } from '../game/types'
import QuickShipOrder from './QuickShipOrder'
import { planetName } from '../i18n/message'
import { useGameStore, useMe } from '../store/gameStore'
import { ALLOYS_ICON, BUILDING_ICON, CREDITS_ICON, RESEARCH_ICON, SHIP_ICON } from './icons'
import CloseButton from './ui/CloseButton'
import Button from './ui/Button'
import Select from './ui/Select'
import { cn } from './ui/cn'

/** Morale at or below this is shown in red (unrest builds up below 15), up to `OK` in amber. */
const MORALE_LOW = 30
const MORALE_OK = 50

type SortKey = 'name' | 'population' | 'morale' | 'workers' | 'defense' | 'development'

interface Row {
  planet: Planet
  name: string
  home: boolean
  population: number
  housing: number
  morale: number
  unrest: number
  /** Workers beyond the jobs (positive: idle) or short of them (negative: buildings unstaffed). */
  spare: number
  credits: number
  alloys: number
  research: number
  defense: number
  defenseMax: number
  besieged: boolean
  shipyard: boolean
  development: number
}

/**
 * Every colony of the player's in one table (O, or Colonies in the top bar): population, morale and
 * unrest, workers, output, defense, what its construction queue and shipyard are doing (idle ones
 * stand out) and its build mode. Columns sort; a row's name opens its planet view (over this list,
 * which is still there when it closes). Ticked colonies get one build mode at once. On phones and
 * tablets held upright (below lg) each colony is a card, sorted from a list (the table would scroll sideways).
 */
export default function ColonyOverview() {
  const { t } = useTranslation()
  const game = usePanelGame()
  const me = useMe()
  const { setOverviewOpen, openPlanet, focusSystem, selectSystem, issueAll } = useGameStore.getState()
  const [sort, setSort] = useState<{ key: SortKey; descending: boolean }>({ key: 'name', descending: false })
  const [ticked, setTicked] = useState<ReadonlySet<PlanetId>>(new Set())
  if (!game) return null

  const empire = game.empires[me]
  const modesLocked = isLocked(game, 'buildModes')
  const editable = !game.outcome
  const rows: Row[] = coloniesOf(game, me).map((planet) => {
    const report = colonyReport(game, planet)
    const colony = planet.colony!
    return {
      planet,
      name: planetName(game, planet),
      home: planet.systemId === empire.homeSystemId,
      population: colony.population,
      housing: report.housing,
      morale: report.morale,
      unrest: colony.unrest,
      spare: report.workers - report.jobs,
      credits: report.credits,
      alloys: report.alloys,
      research: report.research,
      defense: colony.defense,
      defenseMax: maxDefense(game, planet),
      besieged: isBesieged(game, planet),
      shipyard: planet.surface.some((tile) => tile.building === 'shipyard'),
      development: developmentOf(planet),
    }
  })
  const value = (row: Row): number | string =>
    sort.key === 'name' ? row.name : sort.key === 'population' ? row.population : sort.key === 'morale' ? row.morale : sort.key === 'workers' ? row.spare : sort.key === 'development' ? row.development : row.defense
  rows.sort((a, b) => {
    // The homeworld heads the list by name; otherwise by the column, then by name.
    if (sort.key === 'name' && a.home !== b.home) return a.home ? -1 : 1
    const x = value(a)
    const y = value(b)
    const order = typeof x === 'string' ? x.localeCompare(y as string) : x - (y as number)
    return (sort.descending ? -order : order) || a.name.localeCompare(b.name)
  })

  const close = () => setOverviewOpen(false)
  const sortBy = (key: SortKey) => setSort((s) => ({ key, descending: s.key === key ? !s.descending : key !== 'name' }))
  const chosen = rows.filter((r) => ticked.has(r.planet.id))
  const toggle = (id: PlanetId) => {
    const next = new Set(ticked)
    if (!next.delete(id)) next.add(id)
    setTicked(next)
  }
  const setTax = (planets: readonly Row[], rate: TaxRate) => {
    issueAll(planets.map((r): Command => ({ type: 'setTaxRate', empireId: me, planetId: r.planet.id, rate })))
  }
  const setMode = (planets: readonly Row[], mode: BuildMode) => {
    const orders: Command[] = planets.map((r) => ({ type: 'setBuildMode', empireId: me, planetId: r.planet.id, mode }))
    issueAll(orders)
  }
  const showOnMap = (row: Row) => {
    close()
    focusSystem(row.planet.systemId)
    selectSystem(row.planet.systemId)
  }

  const header = (key: SortKey, label: string, align = 'text-right') => (
    <th scope="col" className={cn('px-2 py-2 font-medium', align)} aria-sort={sort.key === key ? (sort.descending ? 'descending' : 'ascending') : 'none'}>
      <Button onClick={() => sortBy(key)} className="inline-flex min-h-8 items-center gap-1 hover:text-white">
        {label}
        <span aria-hidden="true" className={sort.key === key ? 'text-sky-300' : 'invisible'}>
          {sort.descending ? '▾' : '▴'}
        </span>
      </Button>
    </th>
  )

  // A row's cells, shared by the table and (on phones) the cards.
  const cells = (row: Row) => {
    const colony = row.planet.colony!
    const building = colony.construction[0]
    const ship = colony.shipQueue[0]
    const mode = colony.buildMode ?? 'manual'
    return {
      tick: (
        <input
          type="checkbox"
          className="size-4 accent-sky-500"
          aria-label={t('overview.tick', { planet: row.name })}
          checked={ticked.has(row.planet.id)}
          onChange={() => toggle(row.planet.id)}
        />
      ),
      name: (
        <div className="flex min-w-0 items-center gap-1">
          <Button
            onClick={() => openPlanet(row.planet.id)}
            title={t('overview.openPlanet')}
            className="min-h-8 truncate text-left font-medium text-slate-100 hover:text-sky-300 hover:underline"
          >
            {row.name}
            {row.home && <span className="ml-1.5 text-xs text-amber-300">★</span>}
          </Button>
          <Button
            onClick={() => showOnMap(row)}
            title={t('overview.showOnMap')}
            aria-label={t('overview.showOnMap')}
            className="-my-1 shrink-0 rounded p-1.5 text-xs text-slate-500 hover:bg-slate-800 hover:text-white"
          >
            ⌖
          </Button>
        </div>
      ),
      population: (
        <>
          {row.population.toFixed(1)}
          <span className="text-slate-500"> / {Math.floor(row.housing)}</span>
        </>
      ),
      morale: (
        <>
          <span className={row.morale <= MORALE_LOW ? 'text-red-300' : row.morale < MORALE_OK ? 'text-amber-200' : 'text-emerald-300'}>{Math.round(row.morale)}</span>
          {row.unrest > 0 && <span className="ml-1.5 rounded bg-red-500/20 px-1 text-xs text-red-200">{t('overview.unrest', { count: row.unrest })}</span>}
        </>
      ),
      workers:
        row.spare > 0 ? (
          <span className="text-amber-200">{t('overview.idle', { count: row.spare })}</span>
        ) : row.spare < 0 ? (
          <span className="text-red-300">{t('overview.unstaffed', { count: -row.spare })}</span>
        ) : (
          <span className="text-slate-500">{t('overview.staffed')}</span>
        ),
      development: (
        <>
          {row.development}
          <span className="text-slate-500"> / {DEVELOPMENT.maxLevel}</span>
        </>
      ),
      output: (
        <>
          <span title={t('topBar.credits')}>
            {CREDITS_ICON} {Math.round(row.credits * 10) / 10}
          </span>{' '}
          <span title={t('topBar.alloys')}>
            {ALLOYS_ICON} {Math.round(row.alloys * 10) / 10}
          </span>{' '}
          <span title={t('topBar.research')}>
            {RESEARCH_ICON} {Math.round(row.research * 10) / 10}
          </span>
        </>
      ),
      defense: row.besieged ? (
        <span className="rounded bg-red-500/20 px-1.5 text-xs font-semibold text-red-200">{t('overview.besieged')}</span>
      ) : (
        <>
          {Math.floor(row.defense)}
          <span className="text-slate-500"> / {Math.floor(row.defenseMax)}</span>
        </>
      ),
      construction: building ? (
        <span className="whitespace-nowrap">
          {BUILDING_ICON[building.building]} {t(`building.${building.building}`)}{' '}
          <span className="text-slate-500 tabular-nums">{t('planet.daysShort', { count: building.daysLeft })}</span>
          {colony.construction.length > 1 && <span className="text-slate-500"> +{colony.construction.length - 1}</span>}
        </span>
      ) : mode !== 'manual' ? (
        <span className="text-slate-500">{t('overview.auto')}</span>
      ) : (
        <span className="text-amber-200">{t('overview.idleQueue')}</span>
      ),
      // An editable colony's shipyard is the quick order itself (it shows what is being built); otherwise, the text.
      shipyard: row.shipyard && editable ? (
        <QuickShipOrder planet={row.planet} empire={empire} className="max-w-60" />
      ) : !row.shipyard ? (
        <span className="text-slate-600">—</span>
      ) : ship ? (
        <span className="whitespace-nowrap">
          {colony.repeatShip ? '♾ ' : ''}
          {SHIP_ICON[ship.ship]} {t(`ship.${ship.ship}`)}{' '}
          <span className="text-slate-500 tabular-nums">{t('planet.daysShort', { count: ship.daysLeft })}</span>
          {colony.shipQueue.length > 1 && <span className="text-slate-500"> +{colony.shipQueue.length - 1}</span>}
        </span>
      ) : (
        <span className="text-amber-200">{t('overview.idleQueue')}</span>
      ),
      tax: (
        <Select
          value={taxRateOf(row.planet)}
          disabled={!editable}
          aria-label={t('overview.taxOf', { planet: row.name })}
          title={taxRateHint(t, taxRateOf(row.planet), colony.population)}
          onChange={(e) => setTax([row], e.target.value as TaxRate)}
        >
          {TAX_LEVELS.map((r) => (
            <option key={r} value={r}>
              {t(`tax.${r}`)}
            </option>
          ))}
        </Select>
      ),
      mode: (
        <Select
          value={mode}
          disabled={!editable}
          aria-label={t('overview.buildModeOf', { planet: row.name })}
          onChange={(e) => setMode([row], e.target.value as BuildMode)}
        >
          {BUILD_MODES.map((m) => (
            <option key={m} value={m}>
              {t(`buildMode.${m}`)}
            </option>
          ))}
        </Select>
      ),
    }
  }
  const ticking = editable
  const tickAll = (
    <input
      type="checkbox"
      className="size-4 accent-sky-500"
      aria-label={t('overview.tickAll')}
      checked={rows.length > 0 && chosen.length === rows.length}
      ref={(el) => {
        if (el) el.indeterminate = chosen.length > 0 && chosen.length < rows.length
      }}
      onChange={() => setTicked(new Set(chosen.length === rows.length ? [] : rows.map((r) => r.planet.id)))}
    />
  )
  const SORTS: [SortKey, string][] = [
    ['name', t('overview.colony')],
    ['population', t('overview.population')],
    ['morale', t('overview.morale')],
    ['workers', t('overview.workers')],
    ['development', t('overview.development')],
    ['defense', t('overview.defense')],
  ]
  // A card's line: the column's name, then its value.
  const line = (label: string, value: ReactNode, wide = false) => (
    <div className={cn('flex justify-between gap-2', wide && 'col-span-2')}>
      <dt className="text-slate-500">{label}</dt>
      <dd className="text-right tabular-nums">{value}</dd>
    </div>
  )

  return (
    <div className="pointer-events-auto fixed inset-x-0 bottom-0 top-(--top-bar-h) z-20 flex items-center justify-center bg-slate-950/70 pad-safe-0 sm:pad-safe-4" onClick={close}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="overview-title"
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full flex-col overflow-hidden border-slate-700 bg-slate-900 text-slate-200 shadow-2xl sm:h-auto sm:max-h-[90dvh] sm:max-w-6xl sm:rounded-2xl sm:border"
      >
        <header className="flex items-start gap-3 border-b border-slate-700/70 px-5 py-4">
          <div className="flex-1">
            <h2 id="overview-title" className="text-lg font-semibold">
              🪐 {t('overview.title', { count: rows.length })}
            </h2>
            <p className="text-xs text-slate-400">{t('overview.hint')}</p>
          </div>
          <CloseButton onClick={close} label={t('overview.close')} />
        </header>
        <div className="min-h-0 flex-1 overflow-auto">
          {/* Below lg (phones, upright tablets): cards instead of the table, which would scroll sideways. */}
          <div className="sticky top-0 z-10 flex items-center gap-3 border-b border-slate-700/70 bg-slate-900 px-4 py-2 text-xs text-slate-400 lg:hidden">
            {ticking && tickAll}
            <label className="flex flex-1 items-center gap-2">
              {t('overview.sortBy')}
              <Select value={sort.key} onChange={(e) => setSort({ key: e.target.value as SortKey, descending: e.target.value !== 'name' })}>
                {SORTS.map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </Select>
            </label>
            <Button
              onClick={() => setSort((s) => ({ ...s, descending: !s.descending }))}
              aria-label={sort.descending ? t('overview.descending') : t('overview.ascending')}
              title={sort.descending ? t('overview.descending') : t('overview.ascending')}
              className="min-h-8 min-w-8 rounded-md border border-slate-600 text-sky-300"
            >
              {sort.descending ? '▾' : '▴'}
            </Button>
          </div>
          <ul className="divide-y divide-slate-800 lg:hidden">
            {rows.map((row) => {
              const c = cells(row)
              return (
                <li key={row.planet.id} className="px-4 py-2.5">
                  <div className="flex items-center gap-2">
                    {ticking && c.tick}
                    <div className="min-w-0 flex-1">{c.name}</div>
                    {c.tax}
                    {!modesLocked && c.mode}
                  </div>
                  <dl className="mt-1 grid grid-cols-2 gap-x-4 gap-y-0.5 text-xs">
                    {line(t('overview.population'), c.population)}
                    {line(t('overview.morale'), c.morale)}
                    {line(t('overview.workers'), c.workers)}
                    {line(t('overview.development'), c.development)}
                    {line(t('overview.defense'), c.defense)}
                    {line(t('overview.output'), c.output, true)}
                    {line(t('overview.construction'), c.construction, true)}
                    {line(t('overview.shipyard'), c.shipyard, true)}
                  </dl>
                </li>
              )
            })}
          </ul>
          <table className="w-full min-w-[56rem] text-sm max-lg:hidden">
            <thead className="sticky top-0 z-10 bg-slate-900 text-xs text-slate-400">
              <tr className="border-b border-slate-700/70">
                {ticking && (
                  <th scope="col" className="w-8 pl-4">
                    {tickAll}
                  </th>
                )}
                {header('name', t('overview.colony'), 'text-left')}
                {header('population', t('overview.population'))}
                {header('morale', t('overview.morale'))}
                {header('workers', t('overview.workers'))}
                {header('development', t('overview.development'))}
                <th scope="col" className="px-2 py-2 text-right font-medium">
                  {t('overview.output')}
                </th>
                {header('defense', t('overview.defense'))}
                <th scope="col" className="px-2 py-2 text-left font-medium">
                  {t('overview.construction')}
                </th>
                <th scope="col" className="px-2 py-2 text-left font-medium">
                  {t('overview.shipyard')}
                </th>
                <th scope="col" className="px-2 py-2 text-left font-medium">
                  {t('tax.title')}
                </th>
                {!modesLocked && (
                  <th scope="col" className="px-2 py-2 pr-4 text-left font-medium">
                    {t('buildMode.title')}
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const c = cells(row)
                return (
                  <tr key={row.planet.id} className="border-b border-slate-800 align-middle hover:bg-slate-800/40">
                    {ticking && <td className="pl-4">{c.tick}</td>}
                    <td className="px-2 py-1.5">{c.name}</td>
                    <td className="px-2 py-1.5 text-right tabular-nums">{c.population}</td>
                    <td className="px-2 py-1.5 text-right tabular-nums">{c.morale}</td>
                    <td className="px-2 py-1.5 text-right text-xs tabular-nums">{c.workers}</td>
                    <td className="px-2 py-1.5 text-right tabular-nums">{c.development}</td>
                    <td className="px-2 py-1.5 text-right text-xs whitespace-nowrap tabular-nums">{c.output}</td>
                    <td className="px-2 py-1.5 text-right tabular-nums">{c.defense}</td>
                    <td className="px-2 py-1.5 text-xs">{c.construction}</td>
                    <td className="px-2 py-1.5 text-xs">
                      {c.shipyard}
                    </td>
                    <td className="px-2 py-1.5">{c.tax}</td>
                    {!modesLocked && <td className="px-2 py-1.5 pr-4">{c.mode}</td>}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        {ticking && (
          <footer className="flex flex-wrap items-center gap-2 border-t border-slate-700/70 px-5 py-3 text-sm">
            <span className="flex-1 basis-full text-xs text-slate-400 sm:basis-auto">{t('overview.ticked', { count: chosen.length })}</span>
            <label className="flex items-center gap-2 text-xs text-slate-400">
              {t('tax.title')}
              <Select
                value=""
                disabled={chosen.length === 0}
                aria-label={t('overview.taxTicked')}
                onChange={(e) => e.target.value && setTax(chosen, e.target.value as TaxRate)}
              >
                <option value="">{t('overview.setTax')}</option>
                {TAX_LEVELS.map((r) => (
                  <option key={r} value={r}>
                    {t(`tax.${r}`)}
                  </option>
                ))}
              </Select>
            </label>
            {!modesLocked &&
              BUILD_MODES.map((m) => (
                <Button
                  key={m}
                  disabled={chosen.length === 0}
                  onClick={() => setMode(chosen, m)}
                  variant="outline" size="sm" className="min-h-9 py-0"
                >
                  {t(`buildMode.${m}`)}
                </Button>
              ))}
          </footer>
        )}
      </div>
    </div>
  )
}
