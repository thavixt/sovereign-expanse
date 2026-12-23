import clsx, { type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

/**
 * Joins classes like `clsx`, then lets later Tailwind classes win over earlier ones that do the same
 * thing (`cn('px-4', 'px-2')` is `'px-2'`): so a component's own classes can be overridden by the
 * `className` passed in, which the stylesheet's order alone wouldn't guarantee.
 */
export const cn = (...inputs: ClassValue[]): string => twMerge(clsx(inputs))
