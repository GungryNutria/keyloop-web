import { describe, expect, it } from 'vitest'
import { hace } from './datos'

describe('hace', () => {
  const ahora = Date.parse('2026-12-05T20:00:00Z')
  it('dice minutos, horas y días', () => {
    expect(hace('2026-12-05T19:48:00Z', ahora)).toBe('hace 12 min')
    expect(hace('2026-12-05T19:00:00Z', ahora)).toBe('hace 1 h')
    expect(hace('2026-12-03T20:00:00Z', ahora)).toBe('hace 2 d')
  })
  it('lo reciente es "hace un momento"', () => {
    expect(hace('2026-12-05T19:59:40Z', ahora)).toBe('hace un momento')
  })
})
