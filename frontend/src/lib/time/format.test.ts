import { describe, expect, it } from 'vitest'
import { formatCountdown, formatDateTime, formatPercentage } from './format'

describe('time and formatting helpers', () => {
  it('formats countdowns accurately across second, minute, and hour boundaries', () => {
    expect(formatCountdown(-5)).toBe('00:00')
    expect(formatCountdown(0)).toBe('00:00')
    expect(formatCountdown(59)).toBe('00:59')
    expect(formatCountdown(60)).toBe('01:00')
    expect(formatCountdown(3599)).toBe('59:59')
    expect(formatCountdown(3600)).toBe('01:00:00')
    expect(formatCountdown(3661)).toBe('01:01:01')
  })

  it('formats percentages to 2 decimal places', () => {
    expect(formatPercentage(0)).toBe('0.00%')
    expect(formatPercentage(87.5)).toBe('87.50%')
    expect(formatPercentage(100)).toBe('100.00%')
    expect(formatPercentage(Number.NaN)).toBe('0.00%')
  })

  it('formats UTC timestamps in Asia/Dhaka display timezone', () => {
    const formatted = formatDateTime('2026-12-05T00:00:00Z', 'Asia/Dhaka')
    expect(formatted).toContain('05 Dec 2026')
    expect(formatted.toLowerCase()).toContain('6:00')
    expect(formatDateTime(null)).toBe('—')
  })
})
