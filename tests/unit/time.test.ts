import { describe, it, expect } from 'vitest'
import { formatUs, formatShort, parseTimeToUs } from '../../packages/timeline/time'
import { secondsToUs } from '../../packages/shared-types/types'

describe('formatUs', () => {
  it('formata mm:ss.mmm', () => {
    expect(formatUs(secondsToUs(65.5))).toBe('01:05.500')
  })
  it('formata com horas', () => {
    expect(formatUs(secondsToUs(3661))).toBe('1:01:01.000')
  })
})

describe('parseTimeToUs', () => {
  it('aceita segundos', () => {
    expect(parseTimeToUs('90')).toBe(secondsToUs(90))
  })
  it('aceita mm:ss', () => {
    expect(parseTimeToUs('1:30')).toBe(secondsToUs(90))
  })
  it('aceita hh:mm:ss.mmm', () => {
    expect(parseTimeToUs('1:02:03.500')).toBe(secondsToUs(3723.5))
  })
  it('rejeita inválidos', () => {
    expect(parseTimeToUs('abc')).toBeNull()
    expect(parseTimeToUs('1:99')).toBeNull()
    expect(parseTimeToUs('')).toBeNull()
  })
})

describe('formatShort', () => {
  it('mm:ss', () => {
    expect(formatShort(secondsToUs(75))).toBe('01:15')
  })
})
