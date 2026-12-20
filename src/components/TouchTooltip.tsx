import { useEffect, useState } from 'react'

/** Holding a finger still this long shows the tooltip (as long as a long press on the map). */
const HOLD_MS = 450
/** A finger moving further than this (px) is a drag or a scroll, not a long press. */
const SLOP = 10
/** The bubble goes away on its own after this long. */
const SHOWN_MS = 4000

interface Tip {
  text: string
  /** The element's centre and edges, in viewport pixels. */
  x: number
  top: number
  bottom: number
}

/**
 * Tooltips for touch screens, which never show `title`: holding a finger still on anything with a
 * title shows its text in a bubble, and the tap that ends the press is swallowed, so reading a
 * button's tooltip doesn't press it. Mounted once in App; mice keep the browser's own tooltips.
 */
export default function TouchTooltip() {
  const [tip, setTip] = useState<Tip | null>(null)

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    let hide: ReturnType<typeof setTimeout> | undefined
    let start: { x: number; y: number } | null = null
    let shown = false
    const cancel = () => {
      clearTimeout(timer)
      timer = undefined
      start = null
    }
    const close = () => {
      clearTimeout(hide)
      setTip(null)
    }
    const swallow = (e: Event) => {
      e.preventDefault()
      e.stopPropagation()
    }
    const down = (e: PointerEvent) => {
      close()
      cancel()
      if (e.pointerType === 'mouse') return
      const el = (e.target as Element | null)?.closest?.('[title]') as HTMLElement | null
      const text = el?.title
      if (!el || !text) return
      start = { x: e.clientX, y: e.clientY }
      timer = setTimeout(() => {
        timer = undefined
        const r = el.getBoundingClientRect()
        shown = true
        setTip({ text, x: r.left + r.width / 2, top: r.top, bottom: r.bottom })
        hide = setTimeout(() => setTip(null), SHOWN_MS)
      }, HOLD_MS)
    }
    const move = (e: PointerEvent) => {
      if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > SLOP) {
        cancel()
        if (shown) close()
      }
    }
    const up = () => {
      cancel()
      if (!shown) return
      shown = false
      // The press was for reading: the click it ends in does nothing.
      window.addEventListener('click', swallow, { capture: true, once: true })
      setTimeout(() => window.removeEventListener('click', swallow, true), 400)
    }
    // A long press opens the browser's own menu on some devices: not while it shows a tooltip.
    const menu = (e: Event) => {
      if (timer !== undefined || shown) e.preventDefault()
    }
    window.addEventListener('pointerdown', down, true)
    window.addEventListener('pointermove', move, true)
    window.addEventListener('pointerup', up, true)
    window.addEventListener('pointercancel', cancel, true)
    window.addEventListener('contextmenu', menu, true)
    return () => {
      cancel()
      clearTimeout(hide)
      window.removeEventListener('pointerdown', down, true)
      window.removeEventListener('pointermove', move, true)
      window.removeEventListener('pointerup', up, true)
      window.removeEventListener('pointercancel', cancel, true)
      window.removeEventListener('contextmenu', menu, true)
    }
  }, [])

  if (!tip) return null
  // Above the element if there is room (the finger covers what is below it), else below.
  const above = tip.top > 80
  return (
    <div
      role="tooltip"
      className="pointer-events-none fixed z-[60] max-w-[min(20rem,calc(100vw-1rem))] -translate-x-1/2 rounded-lg border border-slate-600 bg-slate-950/95 px-2.5 py-1.5 text-xs text-slate-100 shadow-xl"
      style={{
        left: Math.min(window.innerWidth - 8, Math.max(8, tip.x)),
        ...(above ? { bottom: window.innerHeight - tip.top + 8 } : { top: tip.bottom + 8 }),
      }}
    >
      {tip.text}
    </div>
  )
}
