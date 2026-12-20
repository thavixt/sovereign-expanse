import { describe, expect, it } from 'vitest'
import { formatAmount } from '../message'

describe('formatAmount', () => {
  it('shows amounts below a thousand as they are, rounded down', () => {
    expect(formatAmount(0)).toBe('0')
    expect(formatAmount(214.9)).toBe('214')
    expect(formatAmount(999.99)).toBe('999')
  })

  it('shows thousands as k, with one decimal below 100k', () => {
    expect(formatAmount(1000)).toBe('1k')
    expect(formatAmount(1234)).toBe('1.2k')
    expect(formatAmount(12_399)).toBe('12.3k')
    expect(formatAmount(99_999)).toBe('99.9k')
    expect(formatAmount(123_456)).toBe('123k')
    expect(formatAmount(999_999)).toBe('999k')
  })

  it('shows millions as M', () => {
    expect(formatAmount(1_250_000)).toBe('1.2M')
    expect(formatAmount(250_000_000)).toBe('250M')
  })

  it('keeps the sign of debts', () => {
    expect(formatAmount(-40)).toBe('−40')
    expect(formatAmount(-2500)).toBe('−2.5k')
  })
})
