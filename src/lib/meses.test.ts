import { describe, expect, it } from 'vitest'
import { mesDeHoy, rangoDeMeses, sumarMeses } from './meses'

describe('meses', () => {
  it('suma y resta meses cruzando el año', () => {
    expect(sumarMeses('2026-11', 2)).toBe('2027-01')
    expect(sumarMeses('2027-01', -2)).toBe('2026-11')
    expect(sumarMeses('2026-12', 12)).toBe('2027-12')
  })
  it('arma rangos incluyendo ambos extremos', () => {
    expect(rangoDeMeses('2026-10', '2026-12')).toEqual(['2026-10', '2026-11', '2026-12'])
    expect(rangoDeMeses('2026-12', '2026-10')).toEqual([])
  })
  it('el mes de hoy usa la zona de la privada y no la del navegador', () => {
    // 1 dic 2026, 03:00 UTC es todavía 30 nov en Monterrey (UTC-6).
    const ahora = new Date('2026-12-01T03:00:00Z')
    expect(mesDeHoy('America/Monterrey', ahora)).toBe('2026-11')
    expect(mesDeHoy('UTC', ahora)).toBe('2026-12')
  })
  it('rechaza un mes inválido', () => {
    expect(() => sumarMeses('dic 2026', 1)).toThrow(RangeError)
  })
})
