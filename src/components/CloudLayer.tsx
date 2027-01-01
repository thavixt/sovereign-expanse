import { useEffect, useRef } from 'react'
import type { PlanetType } from '../game/types'
import { drawClouds, seedOf } from '../tactical/surface/clouds'

/** How long the clouds take to fade out, or back in, in seconds. */
const FADE_SECONDS = 0.35

/**
 * The atmosphere over a planet view's surface (tactical/surface/clouds.ts): clouds and their shadows drifting slowly, on
 * a canvas of their own over the drawing and under the tiles. Animated on its own frames while shown; a still frame with
 * reduced motion. `hidden` fades them out (while a building is being placed, so nothing hides where it goes).
 */
export default function CloudLayer({ seed, type, size, hidden }: { seed: string; type: PlanetType; size: number; hidden: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const hiddenRef = useRef(hidden)
  useEffect(() => {
    hiddenRef.current = hidden
  }, [hidden])

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx || size <= 0) return
    // Soft anyway: drawn at one pixel per CSS pixel, on every device.
    canvas.width = canvas.height = Math.round(size)
    const number = seedOf(seed)
    const still = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const start = performance.now()
    let fade = hiddenRef.current ? 0 : 1
    let last = start
    let frame = 0
    const draw = (now: number) => {
      const dt = (now - last) / 1000
      last = now
      const target = hiddenRef.current ? 0 : 1
      fade = target > fade ? Math.min(target, fade + dt / FADE_SECONDS) : Math.max(target, fade - dt / FADE_SECONDS)
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      drawClouds(ctx, number, type, still ? 0 : (now - start) / 1000, { x: 0, y: 0, w: canvas.width, h: canvas.height }, canvas.width * 1.1, fade)
      if (!still || fade !== target) frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [seed, type, size])

  return <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 block size-full" aria-hidden="true" />
}
