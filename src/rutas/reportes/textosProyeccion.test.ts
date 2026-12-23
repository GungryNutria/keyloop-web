import { describe, expect, it } from 'vitest'
import {
  cohorte, comoSeMideLaConfianza, corridasDelHistorial, etiquetaDeTarjeta, fueraDeLaProyeccion, mesesDelResumen, noIncluidas, notaDeMezcla,
  rangoDeColumnas, resultadoDe, segmentosDelPastel, subtitulo, unirNombres,
  type FilaHistorial, type PrivadaProyectada, type Proyeccion,
} from './textosProyeccion'

const mes = (m: string, horizonte: number, x: number, y: number | null) => ({
  mes: m, horizonte, xCentavos: x, yCentavos: y, zCentavos: x, probableCentavos: 0, estimadoCentavos: 0, rangoMinCentavos: 0, rangoMaxCentavos: 0,
  errorDecimas: 0, confianzaDecimas: 742, etiqueta: 'alta' as const, reparto: [],
})

function privada(nombre: string, cambios: Partial<PrivadaProyectada> = {}): PrivadaProyectada {
  return {
    privadaId: nombre, nombre, modalidad: 'por_tag', fechaCorrida: '2026-12-15', diaInicioPeriodo: 1, mes: '2026-12', tarifaMensualCentavos: 50000, version: 1,
    meses: [mes('2026-12', 1, 100, 50), mes('2027-01', 2, 200, null), mes('2027-02', 3, 300, null)],
    mezcla: { fuente: 'ytd', porcentajes: [{ metodo: 'efectivo', porcentajeDecimas: 475 }, { metodo: 'tarjeta', porcentajeDecimas: 233 }, { metodo: 'transferencia', porcentajeDecimas: 292 }] },
    conteos: { alCorriente: 398, atraso: 14, outliers: 9, porcentajeAlCorrienteDecimas: 966, porcentajeAtrasoDecimas: 34, porcentajeOutliersDecimas: 22, excluidos: { sacado: 31, cancelado: 4, pendiente_activar: 6, sin_cobro: 3, sin_pago: 12, atraso_2_o_mas: 9, suspendido: 2 } },
    parametros: { wapeDecimas: [], pGrupoDecimas: { al_corriente: 946, atraso: 754 }, origenes: 9, avanceDecimas: 0, exposicionDecimas: 0, arranque: null, pAnualEnLineaDecimas: 0, anualidades: { enLinea: 0, total: 0 } },
    ...cambios,
  }
}

const una = (p = privada('Demo Norte')): Proyeccion => ({ corridaId: 'c1', alcance: 'privada', privadas: [p], total: null, matriz: null, omitidas: [], supuestos: [] })
const total = (x: number) => ({ horizonte: 1, xCentavos: x, yCentavos: null, zCentavos: x, probableCentavos: 0, estimadoCentavos: 0, rangoMinCentavos: 0, rangoMaxCentavos: 0, confianzaDecimas: 720, etiqueta: 'alta' as const, reparto: [] })
const todas = (ps: PrivadaProyectada[]): Proyeccion => ({ corridaId: 'c2', alcance: 'todas', privadas: ps, total: [total(1), total(2), total(3)], matriz: null, omitidas: [], supuestos: [] })

describe('textos de la proyección (spec 014, diseño B0-B6)', () => {
  it('une los nombres con comas e "y"; con más de 3, el conteo', () => {
    expect(unirNombres(['Demo Norte', 'Demo Sur'])).toBe('Demo Norte y Demo Sur')
    expect(unirNombres(['A', 'B', 'C'])).toBe('A, B y C')
    expect(unirNombres(['A', 'B', 'C', 'D'])).toBe('4 privadas')
  })

  it('subtítulo por alcance y modalidad', () => {
    expect(subtitulo(undefined)).toBe('Residentes')
    expect(subtitulo(una())).toBe('Residentes · cobro por TAG · cada periodo inicia el día 1')
    expect(subtitulo(una(privada('X', { modalidad: 'por_unidad', diaInicioPeriodo: 15 })))).toBe('Residentes · cobro por casa · cada periodo inicia el día 15')
    expect(subtitulo(todas([privada('Demo Norte'), privada('Demo Sur')]))).toBe('Residentes · Demo Norte y Demo Sur')
  })

  it('"Todas" toma el total con los meses de privadas[0]', () => {
    expect(mesesDelResumen(todas([privada('A')])).map((m) => [m.mes, m.xCentavos])).toEqual([['2026-12', 1], ['2027-01', 2], ['2027-02', 3]])
    expect(etiquetaDeTarjeta('2027-02', 2)).toBe('FEB 2027 · dentro de 2 meses')
    expect(etiquetaDeTarjeta('2026-12', 0)).toBe('DIC 2026 · mes en curso')
  })

  it('nota de la mezcla: ytd con %, año anterior, sin historial y "Todas"', () => {
    expect(notaDeMezcla(una())).toBe('La mitad de lo pendiente se supone por transferencia; la otra mitad, como se cobró en el año: efectivo 47.5 %, transferencia 29.2 % y tarjeta 23.3 %.')
    const anterior = privada('A', { mezcla: { ...privada('A').mezcla, fuente: 'anio_anterior' } })
    expect(notaDeMezcla(una(anterior))).toMatch(/como se cobró el año anterior \(aún no hay cobros este año\): efectivo 47\.5 %/)
    expect(notaDeMezcla(una(privada('A', { mezcla: { fuente: 'sin_historial', porcentajes: [] } })))).toContain('«Sin método asignado»')
    expect(notaDeMezcla(todas([privada('A'), privada('B')]))).toBe('La mitad de lo pendiente se supone por transferencia; la otra mitad, según la mezcla por método del año a la fecha.')
    expect(notaDeMezcla(todas([privada('A'), anterior]))).toBe('La mitad de lo pendiente se supone por transferencia; la otra mitad, según la mezcla de cada privada.')
  })

  it('cohorte de "Todas": suma y recalcula los % sobre la cohorte sumada', () => {
    const sur = privada('Demo Sur', { conteos: { alCorriente: 241, atraso: 8, outliers: 5, porcentajeAlCorrienteDecimas: 0, porcentajeAtrasoDecimas: 0, porcentajeOutliersDecimas: 0, excluidos: { sacado: 18, cancelado: 3, pendiente_activar: 4, sin_cobro: 2, sin_pago: 7, atraso_2_o_mas: 5, suspendido: 1 } } })
    const c = cohorte(todas([privada('Demo Norte'), sur]))
    expect([c.alCorriente, c.atraso, c.outliers]).toEqual([639, 22, 14])
    expect([c.porcentajeAlCorrienteDecimas, c.porcentajeAtrasoDecimas, c.porcentajeOutliersDecimas]).toEqual([967, 33, 21])
    expect(fueraDeLaProyeccion(c.excluidos)).toBe('Fuera de la proyección: 107 (sacados 49, cancelados 7, por activar 10, sin cobro 5, sin pagos 19, con 2 o más periodos de atraso 14, suspendidos 3).')
    expect(comoSeMideLaConfianza(todas([privada('Demo Norte'), sur]))).toBe('Se mide en cada privada contra sus periodos anteriores. Baja en cada mes siguiente porque se proyecta más lejos. Hoy la sostienen: 96.7 % de los TAGs al corriente, 3.3 % con 1 periodo de atraso y 2.1 % con algún pago atípico.')
  })

  it('confianza con menos de 3 orígenes y por casa', () => {
    const p = privada('A', { modalidad: 'por_unidad', parametros: { ...privada('A').parametros, origenes: 2 } })
    expect(comoSeMideLaConfianza(una(p))).toMatch(/^Todavía hay menos de 3 periodos para medir el acierto: se supone un error del 50 %\. .* de las casas al corriente/)
    expect(comoSeMideLaConfianza(una())).toMatch(/^Se mide comparando, en los 9 periodos anteriores,/)
  })

  it('omitidas, rango de la matriz y orden del pastel', () => {
    expect(noIncluidas([{ motivo: 'SIN_TARIFA', privadaId: 'p', nombre: 'Demo Poniente' }, { motivo: 'SIN_TARIFA', privadaId: 'q', nombre: 'B' }])).toBe('No incluidas: Demo Poniente (sin tarifa vigente), B (sin tarifa vigente).')
    expect(rangoDeColumnas(['2026-01', '2026-12'])).toBe('ene a dic 2026')
    expect(rangoDeColumnas(['2025-12', '2026-11'])).toBe('dic 2025 a nov 2026')
    const s = segmentosDelPastel([
      { metodo: 'transferencia', porcentajeDecimas: 500, centavos: 50 }, { metodo: 'sin_metodo', porcentajeDecimas: 500, centavos: 50 },
      { metodo: 'efectivo', porcentajeDecimas: 0, centavos: 0 },
    ])
    expect(s.map((x) => x.clave)).toEqual(['efectivo', 'transferencia', 'sin_metodo'])
    expect(segmentosDelPastel([{ metodo: 'sin_metodo', porcentajeDecimas: 0, centavos: 0 }])).toEqual([])
  })

  it('resultado del histórico y hora solo si hay dos corridas el mismo día', () => {
    const base = { rangoMinCentavos: 100, rangoMaxCentavos: 200 }
    expect(resultadoDe({ ...base, realCentavos: null, periodoCerrado: false })).toBe('Aún no empieza')
    expect(resultadoDe({ ...base, realCentavos: 50, periodoCerrado: false })).toBe('En curso')
    expect(resultadoDe({ ...base, realCentavos: 150, periodoCerrado: true })).toBe('Dentro del rango')
    expect(resultadoDe({ ...base, realCentavos: 99, periodoCerrado: true })).toBe('Abajo del rango')
    expect(resultadoDe({ ...base, realCentavos: 201, periodoCerrado: true })).toBe('Arriba del rango')

    const fila = (corridaId: string, fechaCorrida: string, corridaEn: string, mesObjetivo: string) =>
      ({ corridaId, fechaCorrida, corridaEn, mesObjetivo, horizonte: 1, ...base, xCentavos: 0, yCentavos: null, zCentavos: 0, probableCentavos: 0, estimadoCentavos: 0, confianzaDecimas: 0, etiqueta: 'baja', realCentavos: null, periodoCerrado: false }) as FilaHistorial
    const filas = [
      fila('b', '2026-12-15', '2026-12-15T16:42:00Z', '2026-12'), fila('b', '2026-12-15', '2026-12-15T16:42:00Z', '2027-01'),
      fila('a', '2026-12-15', '2026-12-15T15:05:00Z', '2026-12'), fila('c', '2026-12-12', '2026-12-12T15:05:00Z', '2026-12'),
    ]
    const corridas = corridasDelHistorial(filas, 'America/Monterrey')
    expect(corridas.map((c) => [c.corridaId, c.cuando, c.filas.length])).toEqual([['b', '15 dic 2026 10:42', 2], ['a', '15 dic 2026 09:05', 1], ['c', '12 dic 2026', 1]])
  })
})
