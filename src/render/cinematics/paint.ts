// Small drawing helpers shared by the cinematics' shots. Deterministic (no Math.random), so a shot
// looks the same at the same moment every time, and the dev gallery can scrub it.

/** A fixed pseudo-random number in [0, 1) for an integer (or any number) seed. */
export const rand = (seed: number): number => {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453
  return x - Math.floor(x)
}

export const clamp = (x: number, lo = 0, hi = 1): number => Math.min(hi, Math.max(lo, x))
/** 0 before `a`, 1 after `b`, smoothly between. */
export const ramp = (t: number, a: number, b: number): number => {
  const x = clamp((t - a) / (b - a))
  return x * x * (3 - 2 * x)
}
export const lerp = (a: number, b: number, x: number): number => a + (b - a) * x

/** A night sky: a dark gradient and stars twinkling slowly, drifting by `drift` pixels a second. */
export function sky(ctx: CanvasRenderingContext2D, w: number, h: number, t: number, opts: { top?: string; bottom?: string; stars?: number; drift?: number } = {}) {
  const g = ctx.createLinearGradient(0, 0, 0, h)
  g.addColorStop(0, opts.top ?? '#020617')
  g.addColorStop(1, opts.bottom ?? '#0b1120')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, w, h)
  const count = opts.stars ?? 140
  const drift = opts.drift ?? 2
  for (let i = 0; i < count; i++) {
    const x = (((rand(i) * w + t * drift * (0.4 + rand(i + 500))) % w) + w) % w
    const y = rand(i + 1000) * h
    const a = 0.25 + 0.5 * rand(i + 2000) + 0.2 * Math.sin(t * (0.5 + rand(i + 3000)) + i)
    ctx.fillStyle = `rgba(226, 232, 240, ${clamp(a)})`
    ctx.fillRect(x, y, 1.3, 1.3)
  }
}

/** A soft round glow. */
export function glow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, alpha = 1) {
  if (r <= 0 || alpha <= 0) return
  const g = ctx.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, color)
  g.addColorStop(1, 'rgba(0, 0, 0, 0)')
  ctx.globalAlpha = alpha
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fill()
  ctx.globalAlpha = 1
}

/** A planet lit from the upper left: a radial gradient between `light` and `dark`. */
export function planet(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, light: string, dark: string) {
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r)
  g.addColorStop(0, light)
  g.addColorStop(1, dark)
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fill()
}

/** The Dominion's mark: an eye without a pupil. */
export function dominionEye(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, color: string, alpha: number) {
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.strokeStyle = color
  ctx.lineWidth = Math.max(1.5, size * 0.08)
  ctx.beginPath()
  ctx.moveTo(x - size, y)
  ctx.quadraticCurveTo(x, y - size * 0.75, x + size, y)
  ctx.quadraticCurveTo(x, y + size * 0.75, x - size, y)
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(x, y, size * 0.28, 0, Math.PI * 2)
  ctx.stroke()
  ctx.restore()
}
