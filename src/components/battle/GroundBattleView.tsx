import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { PendingInvasion } from '../../game/types'
import { cssColor, empireName, planetName } from '../../i18n/message'
import { useGameStore, useMe } from '../../store/gameStore'
import { renderResolution } from '../../render/resolution'
import { battleSounds } from '../../audio/battleSounds'
import { fitView, toArena, type View } from '../../tactical/draw'
import type { BattleEnd } from '../../tactical/engine'
import {
  autoResolveGround,
  createGroundBattle,
  groundResult,
  GROUND_UNITS,
  groundStructureAt,
  groundTargetAt,
  groundUnitAt,
  orderGroundAttack,
  orderGroundMove,
  orderGroundRaze,
  retreatResult,
  updateGroundBattle,
  type GroundBattle,
  type GroundSide,
} from '../../tactical/ground'
import { drawGroundBattle } from '../../tactical/groundDraw'
import Kbd from '../ui/Kbd'
import Button from '../ui/Button'
import { cn } from '../ui/cn'

interface Snapshot {
  sides: { side: GroundSide; units: number; batteries: number; turrets: number; troops: number }[]
  ended: BattleEnd | null
  /** The share of its troops the invader loses by retreating (rolled when it landed). */
  retreatLoss: number
}

function snapshotOf(battle: GroundBattle): Snapshot {
  const { troopsLeft, defendersLeft } = groundResult(battle)
  return {
    sides: [
      { side: 'invaders', units: battle.units.filter((u) => u.side === 'invaders').length, batteries: 0, turrets: 0, troops: troopsLeft },
      {
        side: 'defenders',
        units: battle.units.filter((u) => u.side === 'defenders' && u.kind !== 'battery' && u.kind !== 'turret').length,
        batteries: battle.units.filter((u) => u.kind === 'battery').length,
        turrets: battle.units.filter((u) => u.kind === 'turret').length,
        troops: defendersLeft,
      },
    ],
    ended: battle.ended,
    retreatLoss: battle.retreatLoss,
  }
}

/** A press that moves less than this (screen px) is a click, not a selection box. */
const CLICK_SLOP = 5
/** How often the HTML around the battlefield refreshes (ms). */
const PANEL_REFRESH = 200

/**
 * An invasion fought on the planet's surface in 2D (when "Simulated ground battles" is off),
 * as the invader or the defender. Time in the galaxy stands still meanwhile. Select units
 * with a click or a drag, right-click to move them or to attack an enemy unit.
 */
export default function GroundBattleView({ invasion }: { invasion: PendingInvasion }) {
  const { t } = useTranslation()
  const game = useGameStore((s) => s.game)
  const me = useMe()
  const { resolveInvasion } = useGameStore.getState()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const battleRef = useRef<GroundBattle | null>(null)
  const selectedRef = useRef<Set<string>>(new Set())
  const [paused, setPaused] = useState(false)
  // The speed last chosen in a 2D battle, fleet or ground (kept in the settings).
  const [speed, setSpeedState] = useState<1 | 2>(() => useGameStore.getState().settings.battleSpeed)
  const setSpeed = (next: 1 | 2) => {
    setSpeedState(next)
    useGameStore.getState().updateSettings({ battleSpeed: next })
  }
  const pausedRef = useRef(paused)
  const speedRef = useRef(speed)
  const [snapshot, setSnapshot] = useState<Snapshot>({ sides: [], ended: null, retreatLoss: 0 })
  const { fleetId, planetId } = invasion

  useEffect(() => {
    pausedRef.current = paused
    speedRef.current = speed
  }, [paused, speed])

  useEffect(() => {
    const { me } = useGameStore.getState()
    const state = useGameStore.getState().game!
    const battle = createGroundBattle(state, fleetId, planetId, me!)
    battleRef.current = battle
    selectedRef.current = new Set(battle.units.filter((u) => u.side === battle.playerSide).map((u) => u.id))
    const colors = new Map(Object.values(state.empires).map((e) => [e.id, e.color]))
    const species = new Map(Object.values(state.empires).flatMap((e) => (e.species ? [[e.id, e.species] as const] : [])))
    const canvas = canvasRef.current!
    const ctx = canvas.getContext('2d')!
    let view: View = fitView(1, 1)
    let box: { x1: number; y1: number; x2: number; y2: number } | null = null
    let press: { x: number; y: number } | null = null

    const resize = () => {
      const dpr = renderResolution()
      canvas.width = Math.round(canvas.clientWidth * dpr)
      canvas.height = Math.round(canvas.clientHeight * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()
    window.addEventListener('resize', resize)

    let last = performance.now()
    let sinceRefresh = 0
    let frame = 0
    const sounds = battleSounds()
    const loop = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.1)
      last = now
      // The battle also stands still while the menu is open over it.
      if (!pausedRef.current && !useGameStore.getState().optionsOpen && !battle.ended) {
        let left = dt * speedRef.current
        while (left > 0) {
          updateGroundBattle(battle, Math.min(left, 0.05))
          left -= 0.05
        }
      }
      sounds.update({ shots: battle.shots, destroyed: battle.destroyed.map((u) => ({ x: u.x, size: GROUND_UNITS[u.kind].size })), ended: battle.ended })
      for (const id of [...selectedRef.current]) if (!battle.units.some((u) => u.id === id)) selectedRef.current.delete(id)
      view = drawGroundBattle(ctx, canvas.clientWidth, canvas.clientHeight, battle, colors, species, selectedRef.current, box)
      sinceRefresh += dt * 1000
      if (sinceRefresh > PANEL_REFRESH || battle.ended) {
        sinceRefresh = 0
        setSnapshot(snapshotOf(battle))
      }
      frame = requestAnimationFrame(loop)
    }
    frame = requestAnimationFrame(loop)

    const local = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect()
      return { x: e.clientX - rect.left, y: e.clientY - rect.top }
    }
    const onDown = (e: PointerEvent) => {
      if (e.button !== 0) return
      canvas.setPointerCapture(e.pointerId)
      press = local(e)
      box = null
    }
    const onMove = (e: PointerEvent) => {
      if (!press) return
      const p = local(e)
      if (Math.hypot(p.x - press.x, p.y - press.y) > CLICK_SLOP) box = { x1: press.x, y1: press.y, x2: p.x, y2: p.y }
    }
    const onUp = (e: PointerEvent) => {
      if (e.button === 2) {
        const p = toArena(view, local(e).x, local(e).y)
        const ids = [...selectedRef.current]
        // A battery's turret under the pointer is the target, else the unit (or the battery's building).
        // A battery's turret under the pointer is the target, else an enemy unit, else (the invader) a building to raze.
        const target = groundTargetAt(battle, p.x, p.y)
        const structure = groundStructureAt(battle, p.x, p.y)
        if (target && target.unit.side !== battle.playerSide) orderGroundAttack(battle, ids, target.unit.id, target.turret)
        else if (structure !== null && battle.playerSide === 'invaders') orderGroundRaze(battle, ids, structure)
        else orderGroundMove(battle, ids, p.x, p.y)
        return
      }
      if (!press) return
      const keep = e.shiftKey
      const mine = battle.units.filter((u) => u.side === battle.playerSide)
      if (box) {
        const a = toArena(view, Math.min(box.x1, box.x2), Math.min(box.y1, box.y2))
        const b = toArena(view, Math.max(box.x1, box.x2), Math.max(box.y1, box.y2))
        const inside = mine.filter((u) => u.x >= a.x && u.x <= b.x && u.y >= a.y && u.y <= b.y).map((u) => u.id)
        selectedRef.current = new Set([...(keep ? selectedRef.current : []), ...inside])
      } else {
        const p = toArena(view, press.x, press.y)
        const hit = groundUnitAt(battle, p.x, p.y)
        const ids = [...selectedRef.current]
        // Touch has no Shift: a tap on one of your own adds it to the selection, or takes it out.
        if (hit && hit.side === battle.playerSide && e.pointerType !== 'mouse') {
          const next = new Set(selectedRef.current)
          if (!next.delete(hit.id)) next.add(hit.id)
          selectedRef.current = next
        } else if (hit && hit.side === battle.playerSide) selectedRef.current = new Set([...(keep ? selectedRef.current : []), hit.id])
        // Touch has no right-click: with units selected, a tap orders them.
        else if (e.pointerType !== 'mouse' && ids.length > 0) {
          const target = groundTargetAt(battle, p.x, p.y)
          const structure = groundStructureAt(battle, p.x, p.y)
          if (target && target.unit.side !== battle.playerSide) orderGroundAttack(battle, ids, target.unit.id, target.turret)
          else if (structure !== null && battle.playerSide === 'invaders') orderGroundRaze(battle, ids, structure)
          else orderGroundMove(battle, ids, p.x, p.y)
        } else if (!keep) selectedRef.current = new Set()
      }
      press = null
      box = null
    }
    const onContextMenu = (e: Event) => e.preventDefault()
    const onKey = (e: KeyboardEvent) => {
      // Not when the game's own keys used it (closing the menu over the battle).
      if (e.code === 'Space' && !e.defaultPrevented) {
        e.preventDefault()
        // Once it is over, Space continues (the result's button); before, it pauses.
        if (battle.ended) {
          if (!e.repeat && !useGameStore.getState().optionsOpen) {
            const { troopsLeft, defendersLeft, buildingsLost, turretsLost } = groundResult(battle)
            useGameStore.getState().resolveInvasion(troopsLeft, defendersLeft, buildingsLost, turretsLost)
          }
        } else setPaused((p) => !p)
      }
      // A: auto-resolve, W: retreat (the invader only), as the buttons do (not over the menu, nor with Ctrl and the like).
      const key = !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !battle.ended && !useGameStore.getState().optionsOpen
      // 1 and 2: the battle's speed, as the buttons set it.
      if (key && (e.key === '1' || e.key === '2')) setSpeed(e.key === '1' ? 1 : 2)
      if (key && e.code === 'KeyA') {
        autoResolveGround(battle)
        setSnapshot(snapshotOf(battle))
      } else if (key && e.code === 'KeyW' && battle.playerSide === 'invaders') {
        const { troopsLeft, defendersLeft, buildingsLost, turretsLost } = retreatResult(battle)
        useGameStore.getState().resolveInvasion(troopsLeft, defendersLeft, buildingsLost, turretsLost)
      }
    }
    canvas.addEventListener('pointerdown', onDown)
    canvas.addEventListener('pointermove', onMove)
    canvas.addEventListener('pointerup', onUp)
    canvas.addEventListener('contextmenu', onContextMenu)
    window.addEventListener('keydown', onKey)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('resize', resize)
      canvas.removeEventListener('pointerdown', onDown)
      canvas.removeEventListener('pointermove', onMove)
      canvas.removeEventListener('pointerup', onUp)
      canvas.removeEventListener('contextmenu', onContextMenu)
      window.removeEventListener('keydown', onKey)
    }
  }, [fleetId, planetId])

  if (!game) return null
  const planet = game.planets[planetId]
  const fleet = game.fleets[fleetId]
  if (!planet?.colony || !fleet) return null
  const playerSide: GroundSide = fleet.owner === me ? 'invaders' : 'defenders'
  const ownerOf = (side: GroundSide) => game.empires[side === 'invaders' ? fleet.owner : planet.colony!.owner]
  const ended = snapshot.ended
  // The battle's result for the game: as it ended, or (retreating) less the rearguard.
  const finish = (retreat: boolean) => {
    if (battleRef.current) {
      const { troopsLeft, defendersLeft, buildingsLost, turretsLost } = retreat ? retreatResult(battleRef.current) : groundResult(battleRef.current)
      resolveInvasion(troopsLeft, defendersLeft, buildingsLost, turretsLost)
    }
  }
  const retreatPercent = Math.round(snapshot.retreatLoss * 100)
  const outcomeKey = ended && `ground.outcome.${playerSide}.${ended}`

  return (
    <div className="pointer-events-auto fixed inset-x-0 bottom-0 top-(--top-bar-h) z-30 flex flex-col bg-slate-950 pad-safe-0 text-slate-200" role="dialog" aria-modal="true" aria-labelledby="ground-title">
      <header className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-slate-700/70 bg-slate-900/30 px-4 py-2">
        <h2 id="ground-title" className="text-lg font-semibold text-amber-300">
          🪖 {t('ground.title', { planet: planetName(game, planet) })}
        </h2>
        <ul className="flex flex-wrap gap-4 text-sm">
          {snapshot.sides.map(({ side, units, batteries, turrets, troops }) => (
            <li key={side} className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-full" style={{ backgroundColor: cssColor(ownerOf(side).color) }} />
              {empireName(t, ownerOf(side))}
              <span className="text-slate-400 tabular-nums">
                {t(side === 'invaders' ? 'ground.tanks' : 'ground.militia', { count: units })}
                {batteries > 0 && ` · ${t('ground.batteries', { count: batteries })}`}
                {turrets > 0 && ` · ${t('ground.turrets', { count: turrets })}`} · {t('ground.troops', { count: Math.ceil(troops) })}
              </span>
            </li>
          ))}
        </ul>
        <div className="ml-auto flex flex-wrap gap-2">
          <Button variant="outline" size="sm" className="rounded-md" onClick={() => setPaused((p) => !p)} aria-keyshortcuts="Space" disabled={!!ended}>
            {paused ? t('tactical.resume') : t('tactical.pause')} <Kbd k="Space" className="ml-1" />
          </Button>
          <div className="flex gap-1" role="group" aria-label={t('tactical.speedLabel')}>
            {([1, 2] as const).map((s) => (
              <Button key={s} variant="outline" size="sm" className="rounded-md" active={speed === s} aria-pressed={speed === s} shortcut={String(s)} onClick={() => setSpeed(s)} disabled={!!ended}>
                {t('tactical.speed', { speed: s })}
              </Button>
            ))}
          </div>
          <Button
            variant="outline" size="sm" className="rounded-md"
            disabled={!!ended}
            onClick={() => {
              const battle = battleRef.current
              if (battle) selectedRef.current = new Set(battle.units.filter((u) => u.side === battle.playerSide).map((u) => u.id))
            }}
          >
            {t('tactical.selectAll')}
          </Button>
          <Button
            variant="outline" size="sm" className="rounded-md"
            disabled={!!ended}
            aria-keyshortcuts="A"
            onClick={() => {
              const battle = battleRef.current
              if (!battle) return
              autoResolveGround(battle)
              setSnapshot(snapshotOf(battle))
            }}
          >
            {t('tactical.autoResolve')} <Kbd k="A" className="ml-1" />
          </Button>
          {playerSide === 'invaders' && (
            <Button variant="outline" tone="amber" size="sm" className="rounded-md" disabled={!!ended} aria-keyshortcuts="W" title={t('ground.retreatHint', { percent: retreatPercent })} onClick={() => finish(true)}>
              {t('ground.retreatCost', { percent: retreatPercent })} <Kbd k="W" className="ml-1" />
            </Button>
          )}
        </div>
      </header>
      <p className="bg-slate-900/40 px-4 py-1 text-xs text-slate-400">{t(playerSide === 'invaders' ? 'ground.hintInvader' : 'ground.hintDefender')}</p>
      <div className="relative min-h-0 flex-1">
        <canvas ref={canvasRef} className="block h-full w-full touch-none" />
        {ended && outcomeKey && (
          <div className="absolute inset-0 flex items-center justify-center bg-slate-950/60">
            <div className="w-full max-w-sm rounded-2xl border border-slate-700 bg-slate-900 p-6 text-center shadow-2xl">
              <p className={cn('text-2xl font-bold', ended === 'victory' ? 'text-emerald-300' : ended === 'defeat' ? 'text-red-300' : 'text-slate-200')}>
                {t(outcomeKey, { planet: planetName(game, planet) })}
              </p>
              <ul className="mt-3 space-y-1 text-sm text-slate-300">
                {snapshot.sides.map(({ side, troops }) => (
                  <li key={side}>
                    {empireName(t, ownerOf(side))}: {t('ground.troops', { count: Math.ceil(troops) })}
                  </li>
                ))}
              </ul>
              <Button variant="solid" block className="mt-5" shortcut="Space" onClick={() => finish(false)}>
                {t('tactical.continue')}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
