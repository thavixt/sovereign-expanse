// What a superweapon looks like going off: an atomic blast around a planet, a planet cracked into
// pieces, a bomber's plasma burst. Plain Canvas 2D with no game state, drawn by the map's effect
// layer (effectLayer.ts) over the galaxy, and by the dev gallery's Effects tab to tune them. Every
// effect is drawn around (x, y) at `r` pixels (about a system's ring on the map), `t` seconds after
// it started; `seed` varies the debris from one blast to the next.

export const FX_KINDS = ['atomicBomb', 'planetCracker', 'suicideBomber'] as const
export type FxKind = (typeof FX_KINDS)[number]

/** How long each effect lasts, in seconds. */
export const FX_DURATION: Record<FxKind, number> = { atomicBomb: 3.4, planetCracker: 4, suicideBomber: 1.8 }

/** The player's log entries that start each effect (on the map: effectLayer.ts). */
export const FX_OF_LOG: Readonly<Record<string, FxKind>> = {
  'log.atomicBombDropped': 'atomicBomb',
  'log.colonyBombed': 'atomicBomb',
  'log.planetShattered': 'planetCracker',
  'log.colonyShattered': 'planetCracker',
  'log.bomberDetonated': 'suicideBomber',
}

/** The sound each one makes (see audio/sounds.ts). */
export const FX_SOUND = { atomicBomb: 'nuke', planetCracker: 'shatter', suicideBomber: 'bomberBlast' } as const

const TAU = Math.PI * 2
const clamp01 = (x: number) => Math.max(0, Math.min(1, x))
/** 0 → 1 over [a, b]. */
const phase = (t: number, a: number, b: number) => clamp01((t - a) / (b - a))
const easeOut = (x: number) => 1 - (1 - x) ** 3

/** A small seeded random generator (effects must look the same in the gallery and the game for a seed). */
function random(seed: number): () => number {
  let s = seed >>> 0 || 1
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let x = Math.imul(s ^ (s >>> 15), s | 1)
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61)
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296
  }
}

function glow(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, stops: [number, string][]) {
  if (radius <= 0) return
  const g = ctx.createRadialGradient(x, y, 0, x, y, radius)
  for (const [at, color] of stops) g.addColorStop(at, color)
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(x, y, radius, 0, TAU)
  ctx.fill()
}

function ring(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, width: number, color: string) {
  if (radius <= 0 || width <= 0) return
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.beginPath()
  ctx.arc(x, y, radius, 0, TAU)
  ctx.stroke()
}

/** Sparks flying out from (x, y): `count` of them, `reach` × r at the end. */
function sparks(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, t: number, count: number, reach: number, color: (a: number) => string, rnd: () => number) {
  for (let i = 0; i < count; i++) {
    const angle = rnd() * TAU
    const speed = 0.4 + rnd() * 0.6
    const life = 0.5 + rnd() * 0.7
    const k = clamp01(t / life)
    if (k >= 1) continue
    const d = r * reach * speed * easeOut(k)
    const px = x + Math.cos(angle) * d
    const py = y + Math.sin(angle) * d
    const tail = r * 0.25 * speed * (1 - k)
    ctx.strokeStyle = color(1 - k)
    ctx.lineWidth = Math.max(1, r * 0.06)
    ctx.beginPath()
    ctx.moveTo(px, py)
    ctx.lineTo(px - Math.cos(angle) * tail, py - Math.sin(angle) * tail)
    ctx.stroke()
  }
}

/** An atomic bomb: a blinding flash, a fireball wrapping the planet, a shockwave, then a sick green glow that lingers. */
function atomicBomb(ctx: CanvasRenderingContext2D, t: number, x: number, y: number, r: number, rnd: () => number) {
  // The shockwave, racing out and fading.
  const wave = phase(t, 0.05, 1.6)
  if (wave < 1) {
    ring(ctx, x, y, r * (1 + 5 * easeOut(wave)), r * 0.35 * (1 - wave), `rgba(254, 240, 200, ${0.55 * (1 - wave)})`)
    ring(ctx, x, y, r * (0.8 + 4.2 * easeOut(wave)), r * 0.12 * (1 - wave), `rgba(255, 255, 255, ${0.7 * (1 - wave)})`)
  }
  // The fireball: orange to deep red, swelling then sinking.
  const fire = phase(t, 0, 2.6)
  if (fire < 1) {
    const size = r * (1.2 + 1.3 * easeOut(phase(t, 0, 0.7))) * (1 - 0.35 * fire)
    const a = 1 - fire
    glow(ctx, x, y, size * 1.6, [
      [0, `rgba(255, 251, 235, ${a})`],
      [0.25, `rgba(253, 186, 116, ${0.95 * a})`],
      [0.55, `rgba(234, 88, 12, ${0.7 * a})`],
      [1, 'rgba(127, 29, 29, 0)'],
    ])
  }
  // Fallout: a green glow left on the irradiated world.
  const fallout = phase(t, 0.8, FX_DURATION.atomicBomb)
  if (t > 0.8) glow(ctx, x, y, r * 1.6, [[0, `rgba(190, 242, 100, ${0.45 * Math.sin(Math.PI * fallout)})`], [1, 'rgba(101, 163, 13, 0)']])
  sparks(ctx, x, y, r, t, 26, 3.2, (a) => `rgba(253, 224, 71, ${a})`, rnd)
  // The flash over everything.
  const flash = 1 - phase(t, 0, 0.35)
  if (flash > 0) glow(ctx, x, y, r * 6, [[0, `rgba(255, 255, 255, ${flash})`], [0.3, `rgba(255, 255, 255, ${0.5 * flash})`], [1, 'rgba(255, 255, 255, 0)']])
}

/** A Planet Cracker: the lance focuses, the planet glows and cracks, then bursts into tumbling shards and dust. */
function planetCracker(ctx: CanvasRenderingContext2D, t: number, x: number, y: number, r: number, rnd: () => number) {
  const BURST = 1.1
  const shards = Array.from({ length: 14 }, () => ({
    angle: rnd() * TAU,
    speed: 1.5 + rnd() * 2.5,
    spin: (rnd() - 0.5) * 6,
    size: 0.25 + rnd() * 0.35,
    points: Array.from({ length: 5 }, (_, i) => [((i + rnd() * 0.6) / 5) * TAU, 0.6 + rnd() * 0.5] as const),
  }))
  const cracks = Array.from({ length: 7 }, () => ({ angle: rnd() * TAU, bend: (rnd() - 0.5) * 0.8, length: 0.6 + rnd() * 0.4 }))

  if (t < BURST) {
    // Charging: beams converge on the planet, which glows hotter and cracks.
    const charge = phase(t, 0, BURST)
    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * TAU + t * 1.5
      const from = r * (5 - 3.5 * charge)
      ctx.strokeStyle = `rgba(232, 121, 249, ${0.25 + 0.6 * charge})`
      ctx.lineWidth = Math.max(1, r * 0.05 * (1 + charge))
      ctx.beginPath()
      ctx.moveTo(x + Math.cos(angle) * from, y + Math.sin(angle) * from)
      ctx.lineTo(x, y)
      ctx.stroke()
    }
    glow(ctx, x, y, r, [[0, '#64748b'], [0.9, '#334155'], [1, 'rgba(51, 65, 85, 0)']])
    glow(ctx, x, y, r * (0.6 + 0.6 * charge), [[0, `rgba(250, 232, 255, ${charge})`], [0.5, `rgba(217, 70, 239, ${0.7 * charge})`], [1, 'rgba(217, 70, 239, 0)']])
    ctx.strokeStyle = `rgba(254, 215, 170, ${charge})`
    ctx.lineWidth = Math.max(1, r * 0.06)
    for (const c of cracks) {
      const reach = r * c.length * phase(t, 0.3, BURST)
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.quadraticCurveTo(
        x + Math.cos(c.angle + c.bend) * reach * 0.5,
        y + Math.sin(c.angle + c.bend) * reach * 0.5,
        x + Math.cos(c.angle) * reach,
        y + Math.sin(c.angle) * reach,
      )
      ctx.stroke()
    }
    return
  }

  const after = t - BURST
  const out = phase(after, 0, FX_DURATION.planetCracker - BURST)
  // The burst: a magenta flash and shockwave.
  const flash = 1 - phase(after, 0, 0.4)
  if (flash > 0) glow(ctx, x, y, r * 5, [[0, `rgba(255, 255, 255, ${flash})`], [0.25, `rgba(240, 171, 252, ${0.7 * flash})`], [1, 'rgba(192, 38, 211, 0)']])
  const wave = phase(after, 0, 1.3)
  if (wave < 1) ring(ctx, x, y, r * (1 + 5 * easeOut(wave)), r * 0.3 * (1 - wave), `rgba(240, 171, 252, ${0.6 * (1 - wave)})`)
  // The molten core, cooling.
  glow(ctx, x, y, r * 0.8 * (1 - out), [[0, `rgba(254, 215, 170, ${1 - out})`], [1, 'rgba(234, 88, 12, 0)']])
  // Shards of the crust, tumbling away and slowing.
  for (const s of shards) {
    const d = r * (0.5 + s.speed * easeOut(phase(after, 0, 2.4)))
    const px = x + Math.cos(s.angle) * d
    const py = y + Math.sin(s.angle) * d
    const size = r * s.size
    ctx.save()
    ctx.translate(px, py)
    ctx.rotate(s.spin * after)
    ctx.beginPath()
    s.points.forEach(([a, k], i) => {
      const sx = Math.cos(a) * size * k
      const sy = Math.sin(a) * size * k
      if (i === 0) ctx.moveTo(sx, sy)
      else ctx.lineTo(sx, sy)
    })
    ctx.closePath()
    ctx.globalAlpha = 1 - out * 0.7
    ctx.fillStyle = '#475569'
    ctx.fill()
    // The side that faced the core still glows.
    ctx.strokeStyle = `rgba(253, 186, 116, ${1 - out})`
    ctx.lineWidth = Math.max(1, r * 0.05)
    ctx.stroke()
    ctx.restore()
  }
  sparks(ctx, x, y, r, after, 30, 4.5, (a) => `rgba(253, 186, 116, ${a})`, rnd)
  // Dust settling into a ring: the asteroid field left behind.
  ring(ctx, x, y, r * 2.4, r * 0.5, `rgba(148, 163, 184, ${0.18 * Math.sin(Math.PI * out)})`)
}

/** A Suicide Bomber: a blue-white plasma burst with crackling arcs and a quick shockwave. */
function suicideBomber(ctx: CanvasRenderingContext2D, t: number, x: number, y: number, r: number, rnd: () => number) {
  const k = phase(t, 0, FX_DURATION.suicideBomber)
  const swell = easeOut(phase(t, 0, 0.5))
  const wave = phase(t, 0, 0.9)
  if (wave < 1) ring(ctx, x, y, r * (0.6 + 4 * easeOut(wave)), r * 0.25 * (1 - wave), `rgba(165, 243, 252, ${0.7 * (1 - wave)})`)
  glow(ctx, x, y, r * (0.8 + 1.8 * swell) * (1 - 0.5 * k), [
    [0, `rgba(255, 255, 255, ${1 - k})`],
    [0.3, `rgba(103, 232, 249, ${0.85 * (1 - k)})`],
    [0.7, `rgba(59, 130, 246, ${0.45 * (1 - k)})`],
    [1, 'rgba(30, 64, 175, 0)'],
  ])
  // Arcs: jagged bolts flickering out of the burst.
  if (t < 1.1) {
    ctx.strokeStyle = `rgba(224, 242, 254, ${1 - phase(t, 0, 1.1)})`
    ctx.lineWidth = Math.max(1, r * 0.05)
    const flicker = Math.floor(t * 20)
    const bolt = random(flicker * 97 + 13)
    for (let i = 0; i < 5; i++) {
      let angle = bolt() * TAU
      let px = x
      let py = y
      ctx.beginPath()
      ctx.moveTo(px, py)
      for (let step = 0; step < 5; step++) {
        angle += (bolt() - 0.5) * 1.2
        const len = r * (0.3 + 0.4 * swell)
        px += Math.cos(angle) * len
        py += Math.sin(angle) * len
        ctx.lineTo(px, py)
      }
      ctx.stroke()
    }
  }
  sparks(ctx, x, y, r, t, 20, 2.8, (a) => `rgba(186, 230, 253, ${a})`, rnd)
  const flash = 1 - phase(t, 0, 0.2)
  if (flash > 0) glow(ctx, x, y, r * 4, [[0, `rgba(255, 255, 255, ${flash})`], [1, 'rgba(255, 255, 255, 0)']])
}

const DRAW: Record<FxKind, typeof atomicBomb> = { atomicBomb, planetCracker, suicideBomber }

/** Draws an effect `t` seconds after it started (nothing once it is over). Additive light, so blasts brighten what is under them. */
export function drawFx(ctx: CanvasRenderingContext2D, kind: FxKind, t: number, x: number, y: number, r: number, seed: number): void {
  if (t < 0 || t > FX_DURATION[kind]) return
  ctx.save()
  ctx.globalCompositeOperation = kind === 'planetCracker' && t > 1.1 ? 'source-over' : 'lighter'
  DRAW[kind](ctx, t, x, y, r, random(seed))
  ctx.restore()
}
