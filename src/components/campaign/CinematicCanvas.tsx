import { useEffect, useRef } from 'react'
import { drawShotAt, shotStart, timeAt, type Cues, type Scene } from '../../render/cinematics/cinematic'
import { renderResolution } from '../../render/resolution'

interface Props {
  scene: Scene
  /** Each shot's length in seconds (one per paragraph of the text beside it). */
  durations: readonly number[]
  /** When each paragraph's cues are spoken (`sceneCues`): the shots time their events by them. */
  cues: readonly Cues[]
  /** A request to jump to a shot (a new `nonce` each time). */
  seek: { shot: number; nonce: number }
  /**
   * On its own clock, each shot running its length (true); or held (false): a shot plays on until
   * the next seek, as the narration reads its paragraph.
   */
  follow: boolean
  /** Called when another shot comes on, by itself or after a seek. */
  onShot: (shot: number) => void
}

/** A cinematic playing on a canvas that fills its box: its own clock, the shot told back to the text beside it. */
export default function CinematicCanvas({ scene, durations, cues, seek, follow, onShot }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  // The shot on screen, how long it has run, how long the one before it ran (for the cross-fade).
  const clock = useRef({ shot: 0, t: 0, previousEnd: 0, told: -1 })
  // The latest props for the drawing loop, which runs on its own (a re-render must not restart it).
  const latest = useRef({ durations, cues, follow, onShot })
  const timing = durations.join(',')

  useEffect(() => {
    latest.current = { durations, cues, follow, onShot }
  })

  // A jump to a paragraph's shot (only when asked: a new nonce).
  useEffect(() => {
    if (seek.nonce > 0) clock.current = { ...clock.current, shot: seek.shot, t: 0, previousEnd: clock.current.t }
  }, [seek.nonce, seek.shot])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')!
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let frame = 0
    let last = performance.now()
    const draw = (now: number) => {
      // A frame's timestamp can be a little before the performance.now() read when the loop began, so
      // never let time run backwards (a shot drawn at t < 0 can give a negative radius).
      const dt = Math.min(0.1, Math.max(0, (now - last) / 1000))
      last = now
      const { durations: d, cues: at, follow: auto, onShot: tell } = latest.current
      const c = clock.current
      c.t += dt
      // On its own clock, a shot gives way to the next once it has run its length.
      if (auto) {
        const at = timeAt(d, shotStart(d, c.shot) + c.t)
        if (at.shot !== c.shot) c.previousEnd = d[at.shot - 1]
        c.shot = at.shot
        c.t = at.t
      }
      const scale = renderResolution()
      const w = canvas.clientWidth
      const h = canvas.clientHeight
      if (canvas.width !== Math.round(w * scale) || canvas.height !== Math.round(h * scale)) {
        canvas.width = Math.round(w * scale)
        canvas.height = Math.round(h * scale)
      }
      ctx.setTransform(scale, 0, 0, scale, 0, 0)
      drawShotAt(ctx, scene, c.shot, c.t, c.previousEnd, w, h, still, at)
      if (c.shot !== c.told) {
        c.told = c.shot
        tell(c.shot)
      }
      frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [scene, timing])

  return <canvas ref={canvasRef} aria-hidden="true" className="block h-full w-full rounded-xl bg-slate-950" />
}
