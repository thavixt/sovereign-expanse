import type { ComponentProps } from 'react'

/**
 * Every button in the interface: a plain `<button>` (`type="button"` unless told otherwise) that grows
 * under a mouse pointer (not while disabled, nor with reduced motion; `hover:` applies only on devices
 * that can hover, so touch screens never see it stuck). Takes everything a `<button>` does, `ref` included.
 */
export default function Button({ className, type = 'button', ...props }: ComponentProps<'button'>) {
  return (
    // oxlint-disable-next-line react/button-has-type -- the type is the caller's, "button" by default
    <button
      type={type}
      className={`transition motion-safe:enabled:hover:scale-105 ${className ?? ''}`}
      {...props}
    />
  )
}
