// Drawing the 2D battle on a canvas (2D context): background, ships, hull bars, selection,
// orders, laser shots and explosions.
import { Rng, seedFromString } from '../game/rng'
import type { EmpireId, ShipId } from '../game/types'
import { ARENA, seen, type Cloud, type Rock, type TacticalBattle } from './engine'
import { drawShip, SHIP_SIZE } from './shipShapes'
import type { SpeciesId } from '../game/data/species'

export interface View {
  /** Screen px per battlefield unit, and where the battlefield starts on screen. */
  scale: number
  offsetX: number
  offsetY: number
}

/** Fits the battlefield into a canvas of the given size (centred, keeping its shape). */
export function fitView(width: number, height: number): View {
  const scale = Math.min(width / ARENA.width, height / ARENA.height)
  return { scale, offsetX: (width - ARENA.width * scale) / 2, offsetY: (height - ARENA.height * scale) / 2 }
}

export const toArena = (view: View, sx: number, sy: number) => ({ x: (sx - view.offsetX) / view.scale, y: (sy - view.offsetY) / view.scale })

/** Background stars (fixed seed: the same every battle). */
const STARS = (() => {
  const rng = new Rng(4242)
  return Array.from({ length: 160 }, () => ({ x: rng.range(0, ARENA.width), y: rng.range(0, ARENA.height), r: rng.range(0.4, 1.3), a: rng.range(0.2, 0.7) }))
})()

const css = (color: number, alpha = 1) =>
  `rgba(${(color >> 16) & 255}, ${(color >> 8) & 255}, ${color & 255}, ${alpha})`

export function drawBattle(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  battle: TacticalBattle,
  colors: ReadonlyMap<EmpireId, number>,
  species: ReadonlyMap<EmpireId, SpeciesId>,
  selected: ReadonlySet<ShipId>,
  box: { x1: number; y1: number; x2: number; y2: number } | null,
): View {
  const view = fitView(width, height)
  ctx.clearRect(0, 0, width, height)
  ctx.fillStyle = '#020617'
  ctx.fillRect(0, 0, width, height)

  ctx.save()
  ctx.translate(view.offsetX, view.offsetY)
  ctx.scale(view.scale, view.scale)

  // The battlefield.
  const glow = ctx.createRadialGradient(ARENA.width / 2, ARENA.height / 2, 50, ARENA.width / 2, ARENA.height / 2, ARENA.width * 0.7)
  glow.addColorStop(0, 'rgba(30, 58, 138, 0.25)')
  glow.addColorStop(1, 'rgba(2, 6, 23, 0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, ARENA.width, ARENA.height)
  ctx.strokeStyle = 'rgba(100, 116, 139, 0.35)'
  ctx.lineWidth = 1 / view.scale
  ctx.strokeRect(0, 0, ARENA.width, ARENA.height)
  for (const s of STARS) {
    ctx.fillStyle = `rgba(226, 232, 240, ${s.a})`
    ctx.beginPath()
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2)
    ctx.fill()
  }
  // A nebula's clouds, or an asteroid field's rocks.
  if (battle.terrain === 'nebula') drawNebula(ctx, battle.systemId)
  for (const cloud of battle.clouds ?? []) drawCloud(ctx, cloud)
  for (const rock of battle.rocks) drawRock(ctx, rock, battle.systemId)

  // Orders of the selected ships.
  ctx.setLineDash([6, 6])
  ctx.lineWidth = 1.2
  for (const u of battle.units) {
    if (!selected.has(u.id) || !u.order) continue
    const target = u.order.kind === 'attack' ? battle.units.find((t) => t.id === (u.order as { target: ShipId }).target) : u.order
    if (!target) continue
    ctx.strokeStyle = u.order.kind === 'attack' ? 'rgba(248, 113, 113, 0.6)' : 'rgba(125, 211, 252, 0.5)'
    ctx.beginPath()
    ctx.moveTo(u.x, u.y)
    ctx.lineTo(target.x, target.y)
    ctx.stroke()
  }
  ctx.setLineDash([])

  // Laser shots.
  for (const shot of battle.shots) {
    ctx.strokeStyle = css(colors.get(shot.owner) ?? 0xffffff, 1 - shot.age / 0.25)
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(shot.x1, shot.y1)
    ctx.lineTo(shot.x2, shot.y2)
    ctx.stroke()
  }

  // Ships: one lying hidden in a nebula's clouds is not seen by its enemies, and faint to its own side.
  for (const u of battle.units) {
    // Hidden unless it fired lately (then seen by all, drawn as usual).
    const hidden = (battle.hidden?.includes(u.id) ?? false) && !seen(battle, u)
    if (hidden && u.owner !== battle.playerId) continue
    const color = colors.get(u.owner) ?? 0xffffff
    const size = SHIP_SIZE[u.type]
    ctx.save()
    if (hidden) ctx.globalAlpha = HIDDEN_ALPHA
    ctx.translate(u.x, u.y)
    if (selected.has(u.id)) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)'
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.arc(0, 0, size + 6, 0, Math.PI * 2)
      ctx.stroke()
    }
    ctx.rotate(u.heading)
    drawShip(ctx, u.type, size, color, u.damage > 0, species.get(u.owner))
    ctx.restore()
    // Hull bar.
    const share = Math.max(0, u.hull / u.maxHull)
    const barWidth = size * 2.2
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)'
    ctx.fillRect(u.x - barWidth / 2, u.y - size - 9, barWidth, 3)
    ctx.fillStyle = share > 0.5 ? '#4ade80' : share > 0.25 ? '#facc15' : '#f87171'
    ctx.fillRect(u.x - barWidth / 2, u.y - size - 9, barWidth * share, 3)
  }
  ctx.globalAlpha = 1

  // Explosions.
  for (const blast of battle.blasts) {
    const t = blast.age / 0.8
    ctx.fillStyle = `rgba(251, 191, 36, ${0.6 * (1 - t)})`
    ctx.beginPath()
    ctx.arc(blast.x, blast.y, blast.size * (1 + 2.5 * t), 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()

  // The selection box (screen space).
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

/** How faint the player's own ships hiding in a nebula's clouds are drawn. */
const HIDDEN_ALPHA = 0.45

/** A nebula's dense cloud, where ships lie hidden: a thick violet haze with a soft edge. */
function drawCloud(ctx: CanvasRenderingContext2D, cloud: Cloud): void {
  const haze = ctx.createRadialGradient(cloud.x, cloud.y, cloud.r * 0.2, cloud.x, cloud.y, cloud.r * 1.15)
  haze.addColorStop(0, 'rgba(147, 51, 234, 0.34)')
  haze.addColorStop(0.75, 'rgba(147, 51, 234, 0.2)')
  haze.addColorStop(1, 'rgba(147, 51, 234, 0)')
  ctx.fillStyle = haze
  ctx.beginPath()
  ctx.arc(cloud.x, cloud.y, cloud.r * 1.15, 0, Math.PI * 2)
  ctx.fill()
}

/** A nebula over the battlefield: violet clouds, shaped from the system's id (its haze is why ranges are short there). */
function drawNebula(ctx: CanvasRenderingContext2D, systemId: string): void {
  const rng = new Rng(seedFromString(`${systemId}:nebula`))
  for (let i = 0; i < 9; i++) {
    const x = rng.range(0, ARENA.width)
    const y = rng.range(0, ARENA.height)
    const r = rng.range(160, 340)
    const cloud = ctx.createRadialGradient(x, y, 0, x, y, r)
    cloud.addColorStop(0, `rgba(168, 85, 247, ${rng.range(0.1, 0.18)})`)
    cloud.addColorStop(1, 'rgba(168, 85, 247, 0)')
    ctx.fillStyle = cloud
    ctx.fillRect(x - r, y - r, r * 2, r * 2)
  }
}

/** An asteroid: a lumpy grey rock, shaded, with a faint ring for the cover around it. */
function drawRock(ctx: CanvasRenderingContext2D, rock: Rock, systemId: string): void {
  // Its shape from its id (it keeps it as it drifts), turned by its angle.
  const rng = new Rng(seedFromString(`${systemId}:rock:${rock.id}`))
  ctx.save()
  ctx.translate(rock.x, rock.y)
  ctx.rotate(rock.angle)
  ctx.translate(-rock.x, -rock.y)
  ctx.beginPath()
  ctx.arc(rock.x, rock.y, rock.r + 12, 0, Math.PI * 2)
  ctx.fillStyle = 'rgba(148, 163, 184, 0.05)'
  ctx.fill()
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.18)'
  ctx.lineWidth = 1
  ctx.setLineDash([4, 6])
  ctx.stroke()
  ctx.setLineDash([])
  const points = 11
  ctx.beginPath()
  for (let i = 0; i < points; i++) {
    const a = (i / points) * Math.PI * 2
    const r = rock.r * rng.range(0.7, 1)
    const [x, y] = [rock.x + Math.cos(a) * r, rock.y + Math.sin(a) * r]
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.closePath()
  const shade = ctx.createRadialGradient(rock.x - rock.r * 0.35, rock.y - rock.r * 0.35, rock.r * 0.1, rock.x, rock.y, rock.r)
  shade.addColorStop(0, '#78716c')
  shade.addColorStop(1, '#292524')
  ctx.fillStyle = shade
  ctx.fill()
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.5)'
  ctx.stroke()
  // A few craters.
  for (let i = 0; i < 3; i++) {
    const a = rng.range(0, Math.PI * 2)
    const d = rng.range(0, rock.r * 0.5)
    ctx.beginPath()
    ctx.arc(rock.x + Math.cos(a) * d, rock.y + Math.sin(a) * d, rock.r * rng.range(0.08, 0.16), 0, Math.PI * 2)
    ctx.fillStyle = 'rgba(28, 25, 23, 0.55)'
    ctx.fill()
  }
  ctx.restore()
}
