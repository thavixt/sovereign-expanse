import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { EmpireId, GameState, ShipId, SystemId } from '../../game/types'
import { cssColor, empireName, systemName } from '../../i18n/message'
import { isOutsider } from '../../game/diplomacy/relations'
import { useGameStore } from '../../store/gameStore'
import { renderResolution } from '../../render/resolution'
import { battleSounds } from '../../audio/battleSounds'
import { SHIP_SIZE } from '../../tactical/shipShapes'
import { drawBattle, fitView, toArena, type View } from '../../tactical/draw'
import {
  autoResolve,
  battleResult,
  createBattle,
  orderAttack,
  orderMove,
  unitAt,
  updateBattle,
  type BattleEnd,
  type TacticalBattle,
  AMBUSH,
  NEBULA_RANGE,
  ROCK_COVER,
} from '../../tactical/engine'
import Kbd from '../ui/Kbd'
import Button from '../ui/Button'
import { cn } from '../ui/cn'

interface Snapshot {
  owners: { id: EmpireId; alive: number; lost: number }[]
  ended: BattleEnd | null
}

/** The battle's numbers for the panels: ships alive and lost per empire, and how it ended. */
/** Empires in turn order, the pirates (not in it) last. */
const battleOrder = (state: GameState): EmpireId[] => [...state.empireOrder, ...Object.values(state.empires).filter((e) => isOutsider(e)).map((e) => e.id)]

function snapshotOf(battle: TacticalBattle, order: readonly EmpireId[]): Snapshot {
  const owners = order
    .map((id) => ({
      id,
      alive: battle.units.filter((u) => u.owner === id).length,
      lost: battle.destroyed.filter((u) => u.owner === id).length,
    }))
    .filter((o) => o.alive + o.lost > 0)
  return { owners, ended: battle.ended }
}

/** A press that moves less than this (screen px) is a click, not a selection box. */
const CLICK_SLOP = 5
/** How often the HTML around the battlefield refreshes (ms). */
const PANEL_REFRESH = 200

/**
 * A ship battle fought in 2D (when "Simulated fleet battles" is off). Time in the galaxy
 * stands still meanwhile. Select ships with a click or a drag, right-click to move them or
 * to attack an enemy ship. The result goes back to the game when the player continues.
 */
export default function TacticalBattleView({ systemId }: { systemId: SystemId }) {
  const terrain = useGameStore((s) => s.game?.systems[systemId]?.terrain)
  const { t } = useTranslation()
  const game = useGameStore((s) => s.game)
  const { resolveBattle } = useGameStore.getState()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const battleRef = useRef<TacticalBattle | null>(null)
  const selectedRef = useRef<Set<ShipId>>(new Set())
  const [paused, setPaused] = useState(false)
  // The speed last chosen in a 2D battle, fleet or ground (kept in the settings).
  const [speed, setSpeedState] = useState<1 | 2>(() => useGameStore.getState().settings.battleSpeed)
  const setSpeed = (next: 1 | 2) => {
    setSpeedState(next)
    useGameStore.getState().updateSettings({ battleSpeed: next })
  }
  const pausedRef = useRef(paused)
  const speedRef = useRef(speed)
  // What the panels show, refreshed from the battle a few times a second.
  const [snapshot, setSnapshot] = useState<Snapshot>({ owners: [], ended: null })

  useEffect(() => {
    pausedRef.current = paused
    speedRef.current = speed
  }, [paused, speed])

  // The battle and its render loop.
  useEffect(() => {
    const { me } = useGameStore.getState()
    const state = useGameStore.getState().game!
    const battle = createBattle(state, systemId, me!)
    battleRef.current = battle
    selectedRef.current = new Set(battle.units.filter((u) => u.owner === battle.playerId).map((u) => u.id))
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
        // Small fixed steps keep the fight the same at any frame rate.
        let left = dt * speedRef.current
        while (left > 0) {
          updateBattle(battle, Math.min(left, 0.05))
          left -= 0.05
        }
      }
      sounds.update({ shots: battle.shots, destroyed: battle.destroyed.map((u) => ({ x: u.x, size: SHIP_SIZE[u.type] })), ended: battle.ended })
      for (const id of [...selectedRef.current]) if (!battle.units.some((u) => u.id === id)) selectedRef.current.delete(id)
      view = drawBattle(ctx, canvas.clientWidth, canvas.clientHeight, battle, colors, species, selectedRef.current, box)
      sinceRefresh += dt * 1000
      if (sinceRefresh > PANEL_REFRESH || battle.ended) {
        sinceRefresh = 0
        setSnapshot(snapshotOf(battle, battleOrder(state)))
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
        // Orders for the selected ships.
        const p = toArena(view, local(e).x, local(e).y)
        const ids = [...selectedRef.current]
        const target = unitAt(battle, p.x, p.y)
        if (target && target.owner !== battle.playerId) orderAttack(battle, ids, target.id)
        else orderMove(battle, ids, p.x, p.y)
        return
      }
      if (!press) return
      const keep = e.shiftKey
      const mine = battle.units.filter((u) => u.owner === battle.playerId)
      if (box) {
        const a = toArena(view, Math.min(box.x1, box.x2), Math.min(box.y1, box.y2))
        const b = toArena(view, Math.max(box.x1, box.x2), Math.max(box.y1, box.y2))
        const inside = mine.filter((u) => u.x >= a.x && u.x <= b.x && u.y >= a.y && u.y <= b.y).map((u) => u.id)
        selectedRef.current = new Set([...(keep ? selectedRef.current : []), ...inside])
      } else {
        const p = toArena(view, press.x, press.y)
        const hit = unitAt(battle, p.x, p.y)
        const ids = [...selectedRef.current]
        // Touch has no Shift: a tap on one of your own adds it to the selection, or takes it out.
        if (hit && hit.owner === battle.playerId && e.pointerType !== 'mouse') {
          const next = new Set(selectedRef.current)
          if (!next.delete(hit.id)) next.add(hit.id)
          selectedRef.current = next
        } else if (hit && hit.owner === battle.playerId) selectedRef.current = new Set([...(keep ? selectedRef.current : []), hit.id])
        // Touch has no right-click: with ships selected, a tap orders them.
        else if (e.pointerType !== 'mouse' && ids.length > 0) {
          if (hit) orderAttack(battle, ids, hit.id)
          else orderMove(battle, ids, p.x, p.y)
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
          if (!e.repeat && !useGameStore.getState().optionsOpen) useGameStore.getState().resolveBattle(battleResult(battle), false)
        } else setPaused((p) => !p)
      }
      // A: auto-resolve, W: withdraw, as the buttons do (not over the menu, nor with Ctrl and the like).
      const key = !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !battle.ended && !useGameStore.getState().optionsOpen
      // 1 and 2: the battle's speed, as the buttons set it.
      if (key && (e.key === '1' || e.key === '2')) setSpeed(e.key === '1' ? 1 : 2)
      if (key && e.code === 'KeyA') {
        autoResolve(battle)
        setSnapshot(snapshotOf(battle, battleOrder(state)))
      } else if (key && e.code === 'KeyW') useGameStore.getState().resolveBattle(battleResult(battle), true)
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
  }, [systemId])

  if (!game) return null
  const ended = snapshot.ended
  // Battle actions (event handlers may use the battle itself).
  const withBattle = (action: (battle: TacticalBattle) => void) => () => {
    if (battleRef.current) action(battleRef.current)
  }

  return (
    <div className="pointer-events-auto fixed inset-x-0 bottom-0 top-(--top-bar-h) z-30 flex flex-col bg-slate-950 pad-safe-0 text-slate-200" role="dialog" aria-modal="true" aria-labelledby="battle-title">
      <header className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-slate-700/70 bg-slate-900/35 px-4 py-2">
        <h2 id="battle-title" className="text-lg font-semibold text-red-300">
          ⚔ {t('tactical.title', { system: systemName(game, systemId) })}
        </h2>
        <ul className="flex flex-wrap gap-4 text-sm">
          {snapshot.owners.map(({ id, alive, lost }) => (
            <li key={id} className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-full" style={{ backgroundColor: cssColor(game.empires[id].color) }} />
              {empireName(t, game.empires[id])}
              <span className="text-slate-400 tabular-nums">
                {t('tactical.ships', { count: alive })}
                {lost > 0 && <span className="text-red-300"> ({t('tactical.lost', { count: lost })})</span>}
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
              if (battle) selectedRef.current = new Set(battle.units.filter((u) => u.owner === battle.playerId).map((u) => u.id))
            }}
          >
            {t('tactical.selectAll')}
          </Button>
          <Button
            variant="outline" size="sm" className="rounded-md"
            disabled={!!ended}
            aria-keyshortcuts="A"
            onClick={withBattle((battle) => {
              autoResolve(battle)
              setSnapshot(snapshotOf(battle, battleOrder(game)))
            })}
          >
            {t('tactical.autoResolve')} <Kbd k="A" className="ml-1" />
          </Button>
          <Button
            variant="outline" tone="amber" size="sm" className="rounded-md"
            disabled={!!ended}
            aria-keyshortcuts="W"
            onClick={withBattle((battle) => resolveBattle(battleResult(battle), true))}
          >
            {t('tactical.withdraw')} <Kbd k="W" className="ml-1" />
          </Button>
        </div>
      </header>
      <p className="bg-slate-900/40 px-4 py-1 text-xs text-slate-400">{t('tactical.hint')}</p>
      {/* A nebula or an asteroid field changes the fight: say how. */}
      {terrain && (
        <p className={cn('bg-slate-900/40 px-4 pb-1 text-xs', terrain === 'nebula' ? 'text-violet-300' : 'text-stone-300')}>
          {t(`tactical.${terrain}`, { range: Math.round((1 - NEBULA_RANGE) * 100), ambush: AMBUSH.damage, seconds: AMBUSH.seconds, cover: Math.round(ROCK_COVER * 100) })}
        </p>
      )}
      <div className="relative min-h-0 flex-1">
        <canvas ref={canvasRef} className="block h-full w-full touch-none" />
        {ended && (
          <div className="absolute inset-0 flex items-center justify-center bg-slate-950/60">
            <div className="w-full max-w-sm rounded-2xl border border-slate-700 bg-slate-900 p-6 text-center shadow-2xl">
              <p className={cn('text-2xl font-bold', ended === 'victory' ? 'text-emerald-300' : ended === 'defeat' ? 'text-red-300' : 'text-slate-200')}>
                {t(`report.outcome.${ended}`)}
              </p>
              <ul className="mt-3 space-y-1 text-sm text-slate-300">
                {snapshot.owners.map(({ id, alive, lost }) => (
                  <li key={id}>
                    {empireName(t, game.empires[id])}: {t('tactical.ships', { count: alive })}, {t('tactical.lost', { count: lost })}
                  </li>
                ))}
              </ul>
              <Button
                variant="solid" block className="mt-5" shortcut="Space"
                onClick={withBattle((battle) => resolveBattle(battleResult(battle), false))}
              >
                {t('tactical.continue')}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
