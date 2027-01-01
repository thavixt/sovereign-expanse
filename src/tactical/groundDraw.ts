// Drawing the 2D ground battle on a canvas: the planet's surface (terrain and buildings, surface/terrain.ts),
// tanks, militia (drawn per species by groundUnits.ts), hit bars, selection, orders, shots and explosions.
import type { EmpireId } from '../game/types'
import { fitView, type View } from './draw'
import { GROUND_UNITS, type GroundBattle } from './ground'
import type { SpeciesId } from '../game/data/species'
import { drawGroundUnit } from './groundUnits'
import { drawBuilding } from './surface/buildings'
import { ARENA } from './engine'
import { Rng } from '../game/rng'
import { battlefieldBackground } from './surface/terrain'
import { drawMarks, drawSmoke, updateMarks } from './surface/marks'
import { drawWeather } from './surface/weather'
import { drawClouds, seedOf } from './surface/clouds'

/** Reduced motion: smoke and weather hold still. */
const stillMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/** A Defense Battery's drawing takes no chances, but drawBuilding wants a stream. */
const BATTERY_RNG = new Rng(1)

const css = (color: number, alpha = 1) => `rgba(${(color >> 16) & 255}, ${(color >> 8) & 255}, ${color & 255}, ${alpha})`

export function drawGroundBattle(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  battle: GroundBattle,
  colors: ReadonlyMap<EmpireId, number>,
  species: ReadonlyMap<EmpireId, SpeciesId>,
  selected: ReadonlySet<string>,
  box: { x1: number; y1: number; x2: number; y2: number } | null,
): View {
  const view = fitView(width, height)
  // The still battlefield (ground, terrain, buildings: surface/terrain.ts), drawn once per view size, at the canvas's density.
  const resolution = ctx.getTransform().a || 1
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.drawImage(battlefieldBackground(battle, view, width, height, resolution, { color: colors.get(battle.defender) ?? 0x94a3b8, species: species.get(battle.defender) }), 0, 0)
  ctx.restore()

  ctx.save()
  ctx.translate(view.offsetX, view.offsetY)
  ctx.scale(view.scale, view.scale)
  // The marks of the fight so far (craters, tracks, wrecks, hit buildings: surface/marks.ts).
  updateMarks(battle)
  drawMarks(ctx, battle)

  // Orders of the selected units.
  ctx.setLineDash([6, 6])
  ctx.lineWidth = 1.2
  for (const u of battle.units) {
    if (!selected.has(u.id) || !u.order) continue
    const order = u.order
    const target = order.kind === 'attack' ? battle.units.find((t) => t.id === order.target) : order.kind === 'raze' ? battle.structures.find((st) => st.tile === order.tile) : order
    if (!target) continue
    ctx.strokeStyle = order.kind === 'move' || order.kind === 'hold' ? 'rgba(125, 211, 252, 0.6)' : order.kind === 'raze' ? 'rgba(251, 146, 60, 0.75)' : 'rgba(248, 113, 113, 0.7)'
    ctx.beginPath()
    ctx.moveTo(u.x, u.y)
    ctx.lineTo(target.x, target.y)
    ctx.stroke()
  }
  ctx.setLineDash([])

  // Shots: tank shells are thick tracers, batteries' thicker and red, militia fire thin ones.
  for (const shot of battle.shots) {
    const fade = 1 - shot.age / 0.2
    const cannon = shot.kind === 'tank' || shot.kind === 'gravTank'
    ctx.strokeStyle = cannon ? `rgba(253, 224, 71, ${fade})` : shot.kind === 'battery' ? `rgba(248, 113, 113, ${fade})` : css(colors.get(shot.owner) ?? 0xffffff, fade)
    ctx.lineWidth = cannon ? 3 : shot.kind === 'battery' ? 4 : 1.2
    ctx.beginPath()
    ctx.moveTo(shot.x1, shot.y1)
    ctx.lineTo(shot.x2, shot.y2)
    ctx.stroke()
  }

  // Damaged buildings: a hit bar over each (they are drawn in the still background).
  for (const st of battle.structures) {
    if (st.hp >= st.maxHp) continue
    const barWidth = 30
    const share = Math.max(0, st.hp / st.maxHp)
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)'
    ctx.fillRect(st.x - barWidth / 2, st.y - 34, barWidth, 3)
    ctx.fillStyle = share > 0.5 ? '#fb923c' : '#f87171'
    ctx.fillRect(st.x - barWidth / 2, st.y - 34, barWidth * share, 3)
  }

  // Defense Batteries: the building itself, its barrel turned to its target (the still background leaves them out).
  const tileSize = Math.min(ARENA.width, ARENA.height) / battle.side
  for (const u of battle.units) {
    if (u.kind !== 'battery') continue
    const turrets = (u.turrets ?? []).map((t) => ({ aim: t.aim, manned: t.hp > 0 }))
    drawBuilding(ctx, BATTERY_RNG, 'defenseBattery', u.x, u.y, tileSize * 0.62, colors.get(u.owner) ?? 0xffffff, species.get(u.owner), turrets)
  }

  for (const u of battle.units) {
    const color = colors.get(u.owner) ?? 0xffffff
    const size = GROUND_UNITS[u.kind].size
    ctx.save()
    ctx.translate(u.x, u.y)
    if (u.kind === 'gravTank') {
      // Its lift field: a bright cyan halo wider than any ring, and a thin rim.
      const glow = ctx.createRadialGradient(0, 0, size * 0.4, 0, 0, size * 2.3)
      glow.addColorStop(0, 'rgba(103, 232, 249, 0.85)')
      glow.addColorStop(0.55, 'rgba(103, 232, 249, 0.35)')
      glow.addColorStop(1, 'rgba(103, 232, 249, 0)')
      ctx.fillStyle = glow
      ctx.beginPath()
      ctx.arc(0, 0, size * 2.3, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = 'rgba(165, 243, 252, 0.8)'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.ellipse(0, 0, size * 1.25, size * 1.25, 0, 0, Math.PI * 2)
      ctx.stroke()
    }
    if (selected.has(u.id)) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)'
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.arc(0, 0, size + 5, 0, Math.PI * 2)
      ctx.stroke()
    }
    if (u.kind === 'turret') {
      drawTurret(ctx, u.heading, size, color)
    } else if (u.kind === 'gravTank') {
      // A hover tank: the species' tank over its lift field (drawn under the selection ring, see above), no tracks.
      ctx.rotate(u.heading)
      drawGroundUnit(ctx, 'tank', size, color, species.get(u.owner))
    } else if (u.kind !== 'battery') {
      ctx.rotate(u.heading)
      drawGroundUnit(ctx, u.kind, size, color, species.get(u.owner))
    }
    ctx.restore()
    const share = Math.max(0, u.hp / u.maxHp)
    const barWidth = size * 2.2
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)'
    ctx.fillRect(u.x - barWidth / 2, u.y - size - 8, barWidth, 3)
    ctx.fillStyle = share > 0.5 ? '#4ade80' : share > 0.25 ? '#facc15' : '#f87171'
    ctx.fillRect(u.x - barWidth / 2, u.y - size - 8, barWidth * share, 3)
  }

  for (const blast of battle.blasts) {
    const t = blast.age / 0.8
    ctx.fillStyle = `rgba(251, 146, 60, ${0.65 * (1 - t)})`
    ctx.beginPath()
    ctx.arc(blast.x, blast.y, blast.size * (1 + 2 * t), 0, Math.PI * 2)
    ctx.fill()
  }
  // Smoke from wrecks and hit buildings, then the world's weather over everything (light: units stay readable).
  const still = stillMotion()
  drawSmoke(ctx, battle, still)
  const visible = { x: -view.offsetX / view.scale, y: -view.offsetY / view.scale, w: width / view.scale, h: height / view.scale }
  drawWeather(ctx, battle.planetType, still ? 0 : battle.time, visible)
  // Clouds high in the air, and their shadows on the ground (surface/clouds.ts): subtle, over everything.
  drawClouds(ctx, seedOf(battle.seed), battle.planetType, still ? 0 : battle.time, visible, ARENA.height * 1.1)
  ctx.restore()

  if (box) {
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.9)'
    ctx.fillStyle = 'rgba(125, 211, 252, 0.1)'
    ctx.lineWidth = 1
    const x = Math.min(box.x1, box.x2)
    const y = Math.min(box.y1, box.y2)
    ctx.fillRect(x, y, Math.abs(box.x2 - box.x1), Math.abs(box.y2 - box.y1))
    ctx.strokeRect(x, y, Math.abs(box.x2 - box.x1), Math.abs(box.y2 - box.y1))
  }
  return view
}

/**
 * A defense turret (turrets.ts) at the origin: a squat octagonal base in its owner's colour, and a barrel turned to
 * `heading` (it never moves, only aims).
 */
function drawTurret(ctx: CanvasRenderingContext2D, heading: number, size: number, color: number): void {
  const hex = `#${color.toString(16).padStart(6, '0')}`
  ctx.fillStyle = 'rgba(15, 23, 42, 0.9)'
  ctx.strokeStyle = hex
  ctx.lineWidth = 1.5
  ctx.beginPath()
  for (let i = 0; i < 8; i++) {
    const a = (Math.PI / 4) * i + Math.PI / 8
    const x = Math.cos(a) * size
    const y = Math.sin(a) * size
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  ctx.rotate(heading)
  ctx.fillStyle = hex
  ctx.fillRect(0, -size * 0.22, size * 1.5, size * 0.44)
  ctx.beginPath()
  ctx.arc(0, 0, size * 0.5, 0, Math.PI * 2)
  ctx.fill()
}
