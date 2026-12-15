import { describe, expect, it } from 'vitest'
import { conSigno, etiquetasDePeriodo, lineaDePeriodos, mesLargo, textoDiferencia } from './textos'

describe('textos del reporte de cierre (spec 012 T-3)', () => {
  it('periodos de la rejilla y de los pasteles', () => {
    expect(etiquetasDePeriodo('2026-12-14')).toEqual({
      dia: { nombre: 'DÍA', periodo: '14 dic 2026' },
      mtd: { nombre: 'MTD', periodo: 'dic 2026' },
      ytd: { nombre: 'YTD', periodo: '2026' },
    })
  })
  it('línea de periodos con la nota del YTD corto solo si los datos empiezan después del 1 ene', () => {
    const r = { fecha: '2026-12-14', mtdDesde: '2026-12-01', ytdDesde: '2026-01-01' }
    expect(lineaDePeriodos({ ...r, datosDesde: '2026-10-01' })).toBe(
      'MTD: 1 al 14 dic 2026 · YTD: 1 ene al 14 dic 2026 · Datos registrados desde el 1 oct 2026, el YTD no incluye lo anterior.',
    )
    expect(lineaDePeriodos({ ...r, datosDesde: '2026-01-01' })).toBe('MTD: 1 al 14 dic 2026 · YTD: 1 ene al 14 dic 2026')
    expect(lineaDePeriodos({ ...r, datosDesde: null })).toBe('MTD: 1 al 14 dic 2026 · YTD: 1 ene al 14 dic 2026')
  })
  it('diferencia del conteo en palabras (UX-D14)', () => {
    expect(textoDiferencia(-5000)).toBe('Faltan $50.00')
    expect(textoDiferencia(2500)).toBe('Sobran $25.00')
    expect(textoDiferencia(0)).toBe('Cuadra')
  })
  it('efecto en la caja con signo', () => {
    expect(conSigno(4550)).toBe('+$45.50')
    expect(conSigno(-60000)).toBe('-$600.00')
    expect(conSigno(0)).toBe('$0.00')
  })
  it('mes con nombre completo', () => {
    expect(mesLargo('2026-10')).toBe('Octubre')
    expect(() => mesLargo('2026-13')).toThrow(RangeError)
  })
})
