import { describe, expect, it } from 'vitest'
import { formatoAdeudo, formatoDecimas, formatoFecha, formatoFechaConDia, formatoFechaCorta, formatoFechaHora, formatoHora, formatoMes, formatoMoneda, formatoMonedaConSigno, formatoNumero, formatoPorcentaje, formatoRangoMeses, leerMonto, mesAbreviado } from './formato'

describe('formatoMoneda (RNF-12)', () => {
  it('formatea centavos como $1,500.00', () => {
    expect(formatoMoneda(150000)).toBe('$1,500.00')
  })
  it('conserva centavos y ceros', () => {
    expect(formatoMoneda(0)).toBe('$0.00')
    expect(formatoMoneda(5)).toBe('$0.05')
    expect(formatoMoneda(123456789)).toBe('$1,234,567.89')
  })
  it('marca los negativos', () => {
    expect(formatoMoneda(-150000)).toBe('-$1,500.00')
  })
  it('rechaza lo que no sea entero', () => {
    expect(() => formatoMoneda(10.5)).toThrow(RangeError)
    expect(() => formatoMoneda(Number.NaN)).toThrow(RangeError)
  })
})

describe('formatoFecha y formatoMes (RNF-12)', () => {
  it('escribe 5 dic 2026 sin cero a la izquierda', () => {
    expect(formatoFecha('2026-12-05')).toBe('5 dic 2026')
    expect(formatoFecha('2027-01-31')).toBe('31 ene 2027')
  })
  it('escribe el mes siempre con año', () => {
    expect(formatoMes('2026-12')).toBe('dic 2026')
    expect(formatoMes('2026-12-01')).toBe('dic 2026')
    expect(formatoMes('2027-01')).toBe('ene 2027')
  })
  it('rechaza fechas inválidas', () => {
    expect(() => formatoFecha('5/12/2026')).toThrow(RangeError)
    expect(() => formatoMes('2026-13')).toThrow(RangeError)
  })
})

describe('formatoFechaHora (zona de la privada)', () => {
  it('convierte a America/Monterrey, que en diciembre es UTC-6', () => {
    expect(formatoFechaHora('2026-12-05T20:30:00Z')).toBe('5 dic 2026, 14:30')
  })
  it('cruza el día cuando la zona lo pide', () => {
    expect(formatoFechaHora('2026-12-06T03:15:00Z')).toBe('5 dic 2026, 21:15')
  })
  it('acepta otra zona', () => {
    expect(formatoFechaHora('2026-12-05T20:30:00Z', 'UTC')).toBe('5 dic 2026, 20:30')
  })
  it('no confunde medianoche con 24:00', () => {
    expect(formatoFechaHora('2026-12-05T06:00:00Z')).toBe('5 dic 2026, 00:00')
  })
})

describe('formatoFechaConDia y formatoHora (spec 010)', () => {
  it('antepone el día de la semana sin pasar por zona', () => {
    expect(formatoFechaConDia('2026-12-14')).toBe('lun 14 dic 2026')
    expect(formatoFechaConDia('2026-12-13')).toBe('dom 13 dic 2026')
    expect(formatoFechaConDia('2027-01-02')).toBe('sáb 2 ene 2027')
  })
  it('la hora sale en la zona de la privada', () => {
    expect(formatoHora('2026-12-14T18:05:00Z')).toBe('12:05')
    expect(formatoHora('2026-12-15T05:30:00Z')).toBe('23:30')
  })
})

describe('leerMonto (AC-UX-16)', () => {
  it('50, 50.00 y $50.00 son el mismo valor', () => {
    expect(leerMonto('50')).toBe(5000)
    expect(leerMonto('50.00')).toBe(5000)
    expect(leerMonto('$50.00')).toBe(5000)
  })
  it('lee separadores de miles y un solo decimal', () => {
    expect(leerMonto('$1,500.5')).toBe(150050)
    expect(leerMonto(' 0.05 ')).toBe(5)
  })
  it('rechaza lo que no es un monto', () => {
    for (const malo of ['', 'abc', '-5', '1.234', '1..2', '$', '5,5,5.x']) expect(leerMonto(malo), malo).toBeNull()
  })
})

describe('formatoAdeudo (SPEC 005, R-7)', () => {
  it('rango del mismo año, un solo mes y cruce de año, con raya U+2013', () => {
    expect(formatoAdeudo({ desde: '2026-09', hasta: '2026-11', meses: 3 })).toBe('sep–nov 2026 (3 meses)')
    expect(formatoAdeudo({ desde: '2026-09', hasta: '2026-09', meses: 1 })).toBe('sep 2026 (1 mes)')
    expect(formatoAdeudo({ desde: '2026-11', hasta: '2027-01', meses: 3 })).toBe('nov 2026–ene 2027 (3 meses)')
  })
})

describe('formatoPorcentaje y formatoDecimas (spec 012, H-8, D-3)', () => {
  it('escribe décimas enteras con un decimal y espacio antes de %', () => {
    expect(formatoPorcentaje(449)).toBe('44.9 %')
    expect(formatoPorcentaje(1000)).toBe('100.0 %')
    expect(formatoPorcentaje(0)).toBe('0.0 %')
    expect(formatoPorcentaje(7)).toBe('0.7 %')
  })
  it('un porcentaje null (total en 0) es una raya', () => {
    expect(formatoPorcentaje(null)).toBe('—')
  })
  it('no vuelve a redondear: 333 es 33.3 y 121 es 12.1 (lo que mande la API)', () => {
    expect(formatoPorcentaje(333)).toBe('33.3 %')
    expect(formatoDecimas(121)).toBe('12.1')
  })
  it('promedios con un decimal, también en cero', () => {
    expect(formatoDecimas(24)).toBe('2.4')
    expect(formatoDecimas(0)).toBe('0.0')
    expect(formatoDecimas(-15)).toBe('-1.5')
  })
  it('rechaza lo que no sean décimas enteras', () => {
    expect(() => formatoDecimas(2.43)).toThrow(RangeError)
  })
  it('mesAbreviado da la etiqueta de la gráfica', () => {
    expect(mesAbreviado('2026-10')).toBe('oct')
    expect(mesAbreviado('2026-01-01')).toBe('ene')
  })
})

describe('formatoMonedaConSigno (spec 011)', () => {
  it('lleva + en positivos, - en negativos y nada en cero', () => {
    expect(formatoMonedaConSigno(4550)).toBe('+$45.50')
    expect(formatoMonedaConSigno(-60000)).toBe('-$600.00')
    expect(formatoMonedaConSigno(0)).toBe('$0.00')
  })
})

describe('formatoRangoMeses y formatoNumero (SPEC 015)', () => {
  it('cuenta los meses del rango, incluidos ambos extremos', () => {
    expect(formatoRangoMeses('2022-03', '2026-11')).toBe('mar 2022–nov 2026 (57 meses)')
    expect(formatoRangoMeses('2026-09', '2026-11')).toBe('sep–nov 2026 (3 meses)')
    expect(formatoRangoMeses('2026-10', '2026-10')).toBe('oct 2026 (1 mes)')
  })
  it('rechaza un rango invertido', () => {
    expect(() => formatoRangoMeses('2026-11', '2026-10')).toThrow(RangeError)
  })
  it('separa miles con coma', () => {
    expect(formatoNumero(1284)).toBe('1,284')
    expect(formatoNumero(0)).toBe('0')
  })
})

describe('formatoFechaCorta (zona de la privada, sin año)', () => {
  it('día y mes del instante en Monterrey; con otra zona, el de esa zona', () => {
    expect(formatoFechaCorta('2026-12-19T18:00:00Z')).toBe('19 dic')
    expect(formatoFechaCorta('2026-12-18T03:00:00Z')).toBe('17 dic')
    expect(formatoFechaCorta('2026-12-18T03:00:00Z', 'UTC')).toBe('18 dic')
  })
})
