import { describe, expect, it } from 'vitest'
import { columnas, columnasPorDia, ejeDeMontos, sectores } from './graficas'

describe('sectores del pastel (spec 012, D-1)', () => {
  it('empieza arriba y avanza en sentido horario, en el orden recibido', () => {
    const s = sectores([{ clave: 'efectivo', centavos: 50 }, { clave: 'tarjeta', centavos: 25 }, { clave: 'transferencia', centavos: 25 }], 72, 72, 64)
    expect(s.map((x) => x.clave)).toEqual(['efectivo', 'tarjeta', 'transferencia'])
    // La mitad: de arriba (72,8) a abajo (72,136); la siguiente cuarta parte termina a la izquierda (8,72).
    expect(s[0]).toEqual({ clave: 'efectivo', circulo: false, d: 'M72,72 L72,8 A64,64 0 0 1 72,136 Z' })
    expect(s[1]).toEqual({ clave: 'tarjeta', circulo: false, d: 'M72,72 L72,136 A64,64 0 0 1 8,72 Z' })
  })
  it('marca el arco grande cuando la porción pasa de la mitad', () => {
    const [primero] = sectores([{ clave: 'efectivo', centavos: 75 }, { clave: 'tarjeta', centavos: 25 }], 72, 72, 64)
    expect(primero).toMatchObject({ circulo: false, d: expect.stringContaining(' 0 1 1 ') })
  })
  it('no dibuja las porciones en 0 y una sola porción es el círculo completo', () => {
    expect(sectores([{ clave: 'efectivo', centavos: 0 }, { clave: 'tarjeta', centavos: 900 }], 72, 72, 64)).toEqual([{ clave: 'tarjeta', circulo: true }])
  })
  it('un total en 0 no da sectores (sin dividir entre cero)', () => {
    expect(sectores([{ clave: 'efectivo', centavos: 0 }, { clave: 'tarjeta', centavos: 0 }], 72, 72, 64)).toEqual([])
  })
})

describe('columnas de gasto por mes (spec 012, B5)', () => {
  it('escala lineal sobre el máximo con altura útil = alto − 52', () => {
    const g = columnas([{ valorCentavos: 100 }, { valorCentavos: 50 }], 216, 220)
    expect(g.base).toBe(192)
    // paso = (216 − 16) / 2 = 100; barra = 62; x = 8 + (100 − 62) / 2 = 27
    expect(g.barras[0]).toEqual({ cx: 58, rect: { x: 27, y: 24, ancho: 62, alto: 168 } })
    expect(g.barras[1]!.rect).toEqual({ x: 127, y: 108, ancho: 62, alto: 84 })
  })
  it('los meses sin datos o en 0 no llevan barra', () => {
    const g = columnas([{ valorCentavos: null }, { valorCentavos: 0 }, { valorCentavos: 10 }], 316, 220)
    expect(g.barras.map((b) => b.rect === null)).toEqual([true, true, false])
  })
  it('un año en 0 no divide entre cero', () => {
    const g = columnas([{ valorCentavos: 0 }, { valorCentavos: null }], 316, 220)
    expect(g.barras.every((b) => b.rect === null)).toBe(true)
  })
})

describe('columnas por día del mes (spec 037, R-1 y R-4)', () => {
  const medidas = { ancho: 374, base: 320, izquierda: 64, arriba: 20, diasDelMes: 31 }
  it('apila en el orden recibido, sin las formas de pago en 0, y el día más alto llena la altura útil', () => {
    const g = columnasPorDia([
      { dia: 1, segmentos: [{ clave: 'efectivo', centavos: 200 }, { clave: 'tarjeta', centavos: 0 }, { clave: 'en_linea', centavos: 100 }] },
      { dia: 2, segmentos: [{ clave: 'efectivo', centavos: 150 }] },
    ], medidas)
    expect(g).toMatchObject({ paso: 10, anchoBarra: 6.2 })
    expect(g.dias[0]).toEqual({ dia: 1, cx: 69, tope: 20, segmentos: [{ clave: 'efectivo', y: 120, alto: 200 }, { clave: 'en_linea', y: 20, alto: 100 }] })
    expect(g.dias[1]).toEqual({ dia: 2, cx: 79, tope: 170, segmentos: [{ clave: 'efectivo', y: 170, alto: 150 }] })
  })
  it('un mes en 0 no divide entre cero', () => {
    expect(columnasPorDia([{ dia: 1, segmentos: [{ clave: 'gasto', centavos: 0 }] }], medidas).dias[0]).toEqual({ dia: 1, cx: 69, tope: 320, segmentos: [] })
  })
})

describe('eje de montos (spec 054)', () => {
  it('hasta 4 marcas en números redondos que cubren el máximo', () => {
    expect(ejeDeMontos(2_768_000)).toEqual({ tope: 3_000_000, marcas: [1_000_000, 2_000_000, 3_000_000] })
    expect(ejeDeMontos(4_000).tope).toBe(10_000)
    for (const maximo of [1, 40_000, 40_001, 99_999, 22_890_000, 7_300_000_001]) {
      const { tope, marcas } = ejeDeMontos(maximo)
      expect(tope).toBeGreaterThanOrEqual(maximo)
      expect(marcas.length).toBeLessThanOrEqual(4)
      expect(marcas.at(-1)).toBe(tope)
    }
  })
  it('las columnas usan el tope del eje como escala', () => {
    const [d] = columnasPorDia([{ dia: 1, segmentos: [{ clave: 'efectivo', centavos: 50 }] }], { ancho: 100, base: 110, izquierda: 0, arriba: 10, diasDelMes: 10, maximo: 100 }).dias
    expect(d!.tope).toBe(60)
  })
})
