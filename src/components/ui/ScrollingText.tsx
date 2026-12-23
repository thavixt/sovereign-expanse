import { useEffect, useRef, useState } from 'react'
import clsx from 'clsx'

/** Seconds the start of the text holds before it scrolls, and the end before it fades back. */
const HOLD_START = 2
const HOLD_END = 2
/** Seconds of each fade (out at the end, in at the start). */
const FADE = 0.4
/** Scrolling speed, in CSS pixels a second: a steady reading pace. */
const SPEED = 40

interface Props {
  text: string
  className?: string
}

/**
 * One line of text that, when it doesn't fit, scrolls so all of it can be read: it holds at the start,
 * slides left until its end is in view, holds, fades out and fades back in at the start, again and
 * again. Text that fits stays still. A new text starts from its beginning; the pointer over it pauses
 * it. With reduced motion it doesn't move, and wraps onto a second line instead.
 */
export default function ScrollingText({ text, className = '' }: Props) {
  const box = useRef<HTMLSpanElement>(null)
  const line = useRef<HTMLSpanElement>(null)
  const animation = useRef<Animation | null>(null)
  const [overflow, setOverflow] = useState(0)
  const [still] = useState(() => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches)

  // How far the line sticks out of its box, measured again whenever either changes size.
  useEffect(() => {
    const outer = box.current
    const inner = line.current
    if (!outer || !inner || still) return
    const measure = () => setOverflow(Math.max(0, Math.ceil(inner.scrollWidth - outer.clientWidth)))
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(outer)
    observer.observe(inner)
    return () => observer.disconnect()
  }, [text, still])

  useEffect(() => {
    const inner = line.current
    if (!inner || still || overflow <= 0 || typeof inner.animate !== 'function') return
    const slide = overflow / SPEED
    const total = HOLD_START + slide + HOLD_END + 2 * FADE
    const at = (seconds: number) => seconds / total
    const start = 'translateX(0)'
    const end = `translateX(${-overflow}px)`
    const fadedOut = at(HOLD_START + slide + HOLD_END + FADE)
    animation.current = inner.animate(
      [
        { transform: start, opacity: 1, offset: 0 },
        { transform: start, opacity: 1, offset: at(HOLD_START) },
        { transform: end, opacity: 1, offset: at(HOLD_START + slide) },
        { transform: end, opacity: 1, offset: at(HOLD_START + slide + HOLD_END) },
        { transform: end, opacity: 0, offset: fadedOut },
        // Back at the start while invisible, then fading in.
        { transform: start, opacity: 0, offset: Math.min(1, fadedOut + 0.0001) },
        { transform: start, opacity: 1, offset: 1 },
      ],
      { duration: total * 1000, iterations: Infinity },
    )
    return () => {
      animation.current?.cancel()
      animation.current = null
    }
  }, [overflow, text, still])

  return (
    <span
      ref={box}
      onPointerEnter={() => animation.current?.pause()}
      onPointerLeave={() => animation.current?.play()}
      className={clsx('block min-w-0 flex-1 overflow-hidden', overflow > 0 && '[mask-image:linear-gradient(to_right,transparent,black_8px,black_calc(100%-8px),transparent)]')}
    >
      <span ref={line} className={clsx(still ? 'line-clamp-2' : 'inline-block px-2 whitespace-nowrap will-change-transform', className)}>
        {text}
      </span>
    </span>
  )
}
