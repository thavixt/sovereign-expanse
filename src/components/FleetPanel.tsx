import { usePanelGame } from '../store/panelGame'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { COLONISABLE } from '../game/data/planets'
import { maxHull } from '../game/economy/modifiers'
import { fleetSpeed, routeDays } from '../game/fleets/movement'
import { bombardBlocker, bombardersOf, daysToSurrender } from '../game/combat/bombard'
import { defendingTroops, invasionTroops } from '../game/combat/combat'
import { fleetAttack, fleetsAt, isBesieged, isDocked } from '../game/state'
import { SHIP_TYPES, type FleetId, type PlanetId, type ShipCounts, type ShipType } from '../game/types'
import { knowledgeOf } from '../game/galaxy/visibility'
import { cssColor, empireName, fleetLabel, planetName, systemName } from '../i18n/message'
import Toggle from './ui/Toggle'
import { GUARD_RANGE } from '../game/data/guard'
import RelationBadge from './RelationBadge'
import { useGameStore, useMe } from '../store/gameStore'
import { SHIP_ICON } from './icons'
import HoldButton from './ui/HoldButton'
import Button from './ui/Button'
import { cn } from './ui/cn'
import { isBase } from '../game/fleets/bases'

export default function FleetPanel({ fleetId }: { fleetId: FleetId }) {
  const { t } = useTranslation()
  const game = usePanelGame()
  const me = useMe()
  const revealMap = useGameStore((s) => s.revealMap)
  const settings = useGameStore((s) => s.settings)
  const { selectFleet, issue, startPatrolPick } = useGameStore.getState()
  /** How many ships of each type to split off. */
  const [splitCounts, setSplitCounts] = useState<ShipCounts>({})
  /** The Disband button was clicked once (a second click confirms). */
  const [disbanding, setDisbanding] = useState(false)
  /** The planet a Planet Cracker is about to fire at (a second click confirms). */
  const [laserTarget, setLaserTarget] = useState<PlanetId | null>(null)
  const fleet = game?.fleets[fleetId]
  if (!game || !fleet) return null

  const owner = game.empires[fleet.owner]
  const mine = fleet.owner === me
  const empireId = me
  const docked = isDocked(fleet)
  const placeName = (id: (typeof fleet)['systemId']) =>
    revealMap || knowledgeOf(game.empires[me], id) !== 'unknown' ? systemName(game, id) : t('fleet.uncharted')
  const destination = fleet.path[fleet.path.length - 1]
  const speed = fleetSpeed(fleet, owner)
  const { guard } = fleet
  // Space bases never leave their planet: no travelling orders, and they merge only with other bases.
  const base = isBase(fleet)
  const etaDays = docked ? 0 : Math.ceil(routeDays(game, fleet))

  // Ships grouped by type, in the usual type order.
  const groups = SHIP_TYPES.map((type) => ({ type, ships: fleet.ships.filter((s) => s.type === type) })).filter((g) => g.ships.length > 0)
  const canSplit = mine && fleet.ships.length > 1
  // Splitting takes the most damaged ships of each type first (e.g. to send them home for repairs).
  const splitIds = groups.flatMap(({ type, ships }) =>
    [...ships]
      .sort((a, b) => a.hull / maxHull(a.type, owner) - b.hull / maxHull(b.type, owner))
      .slice(0, Math.min(splitCounts[type] ?? 0, ships.length))
      .map((s) => s.id),
  )
  // From the previous counts: holding − or + repeats this from a timer.
  const changeSplit = (type: ShipType, delta: number, max: number) =>
    setSplitCounts((counts) => ({ ...counts, [type]: Math.max(0, Math.min(max, (counts[type] ?? 0) + delta)) }))

  const others = mine && docked ? fleetsAt(game, fleet.systemId).filter((f) => f.owner === empireId && f.id !== fleet.id && isBase(f) === base) : []
  const colonyTargets =
    mine && docked && fleet.ships.some((s) => s.type === 'colonyShip')
      ? game.systems[fleet.systemId].planetIds.map((id) => game.planets[id]).filter((p) => COLONISABLE[p.type] && !p.colony && !p.ruin)
      : []

  const troops = invasionTroops(fleet, game.empires[fleet.owner])
  const invasionTargets =
    mine && docked && troops > 0
      ? game.systems[fleet.systemId].planetIds.map((id) => game.planets[id]).filter((p) => p.colony && p.colony.owner !== empireId && isBesieged(game, p))
      : []

  // Orbital Lances: colonies this fleet bombards, or could.
  const bombardTargets = mine ? game.systems[fleet.systemId].planetIds.map((id) => game.planets[id]).filter((p) => bombardBlocker(game, fleet, p) === null) : []

  const laserTargets =
    mine && docked && fleet.ships.some((s) => s.type === 'planetCracker')
      ? game.systems[fleet.systemId].planetIds.map((id) => game.planets[id]).filter((p) => p.ruin !== 'shattered' && p.colony?.owner !== empireId)
      : []


  return (
    <aside className="pointer-events-auto w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-slate-700/70 bg-slate-900/85 text-slate-200 shadow-xl">
      <header className="flex items-start gap-3 border-b border-slate-700/70 p-4">
        <span className="mt-1.5 size-3 shrink-0 rotate-45 rounded-sm" style={{ backgroundColor: cssColor(owner.color) }} />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-lg font-semibold">{fleetLabel(t, fleet)}</h2>
          <p className="text-xs text-slate-400">
            {!mine && (
              <>
                {empireName(t, owner)}
                <RelationBadge empireId={owner.id} />
                {' · '}
              </>
            )}
            {docked
              ? t('fleet.docked', { system: placeName(fleet.systemId) })
              : `${t('fleet.moving', { system: placeName(destination) })}, ${t('fleet.eta', { count: etaDays })}`}
            {' · '}
            {t('fleet.speed', { speed })}
          </p>
          {mine && fleet.guard && (
            <p className={fleet.guard.attack ? 'text-xs text-red-300' : 'text-xs text-amber-300'}>{t(fleet.guard.attack ? 'fleet.attacking' : 'fleet.guarding', { system: placeName(fleet.guard.post) })}</p>
          )}
          {mine && fleet.patrol && (
            <p className="text-xs text-amber-300">
              {t('fleet.patrolling', { a: placeName(fleet.patrol.systems[0]), b: placeName(fleet.patrol.systems[1]) })}
            </p>
          )}
        </div>
        <Button onClick={() => selectFleet(null)} aria-label={t('fleet.close')} variant="ghost">
          ✕
        </Button>
      </header>

      <div className="space-y-3 p-3">
        <ul className="max-h-48 space-y-0.5 overflow-y-auto">
          {groups.map(({ type, ships }) => {
            const hull = ships.reduce((sum, s) => sum + s.hull, 0)
            const fullHull = ships.length * maxHull(type, owner)
            const name = t(`ship.${type}`)
            const splitting = Math.min(splitCounts[type] ?? 0, ships.length)
            return (
              <li key={type} className="flex items-center gap-2 rounded-md px-1.5 py-1 text-sm hover:bg-slate-800/70">
                <span aria-hidden="true">{SHIP_ICON[type]}</span>
                <span className="flex-1">{t('fleet.shipCount', { ship: name, count: ships.length })}</span>
                <span className={cn('text-xs tabular-nums', hull < fullHull - 1e-9 ? 'text-amber-300' : 'text-slate-400')}>
                  {t('fleet.hull', { hull: Math.ceil(hull), max: Math.round(fullHull) })}
                </span>
                {canSplit && (
                  <span className="flex items-center rounded-md bg-slate-950/60" title={t('fleet.splitCount', { ship: name })}>
                    <HoldButton
                      disabled={!docked || splitting === 0}
                      onStep={() => changeSplit(type, -1, ships.length)}
                      label={t('fleet.splitLess', { ship: name })}
                      className="px-1.5 text-slate-400 enabled:hover:text-white disabled:opacity-30"
                    >
                      −
                    </HoldButton>
                    <span className={cn('min-w-4 text-center text-xs tabular-nums', splitting > 0 ? 'text-sky-300' : 'text-slate-500')}>{splitting}</span>
                    <HoldButton
                      disabled={!docked || splitting === ships.length}
                      onStep={() => changeSplit(type, 1, ships.length)}
                      label={t('fleet.splitMore', { ship: name })}
                      className="px-1.5 text-slate-400 enabled:hover:text-white disabled:opacity-30"
                    >
                      +
                    </HoldButton>
                  </span>
                )}
              </li>
            )
          })}
        </ul>

        {mine && (
          <>
            <p className="text-xs text-slate-400">{t(base ? 'fleet.stationaryHint' : 'fleet.moveHint')}</p>
            {guard && (
              <div className="flex items-center justify-between gap-3 rounded-md bg-slate-950/40 px-2 py-1.5 text-sm">
                <span title={t('fleet.retakeHint')}>{t('fleet.retake')}</span>
                <Toggle
                  checked={guard.retake}
                  onChange={(retake) => issue({ type: 'setGuard', empireId, fleetId, guard: { ...guard, retake } })}
                  label={t('fleet.retake')}
                />
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              {!docked && (
                <Button variant="outline" size="sm" onClick={() => issue({ type: 'stopFleet', empireId, fleetId })}>
                  {t('fleet.stop')}
                </Button>
              )}
              {!base && <Button
                variant="outline" tone="amber" size="sm"
                title={t('fleet.patrolHint')}
                data-hint="fleet-patrol"
                onClick={() => startPatrolPick(fleetId)}
              >
                {t('fleet.patrol')}
              </Button>}
              {fleet.patrol && (
                <Button variant="outline" size="sm" onClick={() => issue({ type: 'setPatrol', empireId, fleetId, systems: null })}>
                  {t('fleet.stopPatrol')}
                </Button>
              )}
              {guard ? (
                <Button variant="outline" size="sm" onClick={() => issue({ type: 'setGuard', empireId, fleetId, guard: null })}>
                  {t(guard.attack ? 'fleet.stopAttack' : 'fleet.stopGuard')}
                </Button>
              ) : (
                fleetAttack(fleet) > 0 && !base && (
                  <>
                    <Button
                      variant="outline" tone="amber" size="sm"
                      title={t('fleet.guardHint', { range: GUARD_RANGE })}
                      data-hint="fleet-guard"
                      onClick={() => issue({ type: 'setGuard', empireId, fleetId, guard: { post: destination ?? fleet.systemId, retake: true } })}
                    >
                      {t('fleet.guard')}
                    </Button>
                    <Button
                      variant="outline" tone="red" size="sm"
                      title={t('fleet.attackHint', { range: GUARD_RANGE })}
                      onClick={() => issue({ type: 'setGuard', empireId, fleetId, guard: { post: destination ?? fleet.systemId, retake: true, attack: true } })}
                    >
                      {t('fleet.attackArea')}
                    </Button>
                  </>
                )
              )}
              {others.map((other) => (
                <Button
                  key={other.id}
                  variant="outline" size="sm"
                  onClick={() => issue({ type: 'mergeFleets', empireId, fleetId, otherFleetId: other.id })}
                >
                  {t('fleet.mergeWith', { fleet: fleetLabel(t, other) })}
                </Button>
              ))}
              {colonyTargets.map((planet) => (
                <Button
                  key={planet.id}
                  variant="outline" tone="emerald" size="sm"
                  data-hint="fleet-colonise"
                  onClick={() => issue({ type: 'colonise', empireId, fleetId, planetId: planet.id })}
                >
                  {t('fleet.colonise', { planet: `${planetName(game, planet)} (${t(`planetType.${planet.type}`)})` })}
                </Button>
              ))}
              {invasionTargets.map((planet) => {
                const defenders = Math.floor(defendingTroops(game, planet))
                return (
                  <Button
                    key={planet.id}
                    data-hint="fleet-invade"
                    variant="outline" tone="red" size="sm"
                    onClick={() => issue({ type: 'invade', empireId, fleetId, planetId: planet.id, tactical: !settings.simulatedGroundBattles })}
                  >
                    {t('fleet.invade', { planet: planetName(game, planet) })}
                    <span className={cn('block text-xs', troops > defendingTroops(game, planet) ? 'text-emerald-300' : 'text-red-300')}>
                      {t('fleet.invadeOdds', { troops, defenders })}
                    </span>
                  </Button>
                )
              })}
              {bombardTargets.map((planet) => {
                const on = fleet.bombarding === planet.id
                // With it, or as it is if it already does.
                const days = daysToSurrender(game, planet, [...bombardersOf(game, planet).filter((f) => f.id !== fleet.id), fleet])
                return (
                  <Button
                    key={planet.id}
                    aria-pressed={on}
                    data-hint="fleet-bombard"
                    variant="outline" tone="orange" size="sm" active={on}
                    title={t('fleet.bombardHint')}
                    onClick={() => issue({ type: 'bombard', empireId, fleetId, planetId: on ? null : planet.id })}
                  >
                    {t(on ? 'fleet.stopBombard' : 'fleet.bombard', { planet: planetName(game, planet) })}
                    {days !== null && <span className="block text-xs text-orange-300">{t('fleet.surrender', { count: days })}</span>}
                  </Button>
                )
              })}
              {laserTargets.map((planet) => (
                <Button
                  key={planet.id}
                  variant="outline" tone="fuchsia" size="sm" active={laserTarget === planet.id}
                  onClick={() => {
                    if (laserTarget !== planet.id) setLaserTarget(planet.id)
                    else if (issue({ type: 'firePlanetLaser', empireId, fleetId, planetId: planet.id })) setLaserTarget(null)
                  }}
                >
                  {t(laserTarget === planet.id ? 'fleet.laserConfirm' : 'fleet.laser', { planet: planetName(game, planet) })}
                </Button>
              ))}
              {canSplit && (
                <Button
                  variant="outline" size="sm"
                  disabled={!docked || splitIds.length === 0 || splitIds.length === fleet.ships.length}
                  onClick={() => {
                    if (issue({ type: 'splitFleet', empireId, fleetId, shipIds: splitIds })) setSplitCounts({})
                  }}
                >
                  {splitIds.length > 0 ? t('fleet.splitN', { count: splitIds.length }) : t('fleet.split')}
                </Button>
              )}
              <Button
                variant="outline" tone={disbanding ? 'red' : 'neutral'} size="sm" active={disbanding}
                title={t('fleet.disbandHint')}
                onBlur={() => setDisbanding(false)}
                onClick={() => {
                  if (!disbanding) {
                    setDisbanding(true)
                    return
                  }
                  setDisbanding(false)
                  const shipIds = splitIds.length > 0 ? splitIds : fleet.ships.map((s) => s.id)
                  if (issue({ type: 'disbandShips', empireId, fleetId, shipIds })) setSplitCounts({})
                }}
              >
                {disbanding ? t('fleet.disbandConfirm', { count: splitIds.length || fleet.ships.length }) : t('fleet.disband')}
              </Button>
            </div>
          </>
        )}
      </div>
    </aside>
  )
}
