import { describe, expect, it } from 'vitest'
import { comoEran, conMasCobro, corteDelDia, diasSinCerrar, efectoDeLosCambios, loGuardado, monto, montoORaya, PERIODO, rango, separarFilas, sinMovimiento, type FilaDePeriodo, queSeCorrigio } from './textos'

const HOY = '2026-12-14'
const fila = (clave: string, x: Partial<FilaDePeriodo> = {}): FilaDePeriodo => ({
  clave, efectivoCentavos: 0, tarjetaCentavos: 0, transferenciaCentavos: 0, enLineaCentavos: 0, cobradoCentavos: 0, gastosCentavos: 0, devolucionesCentavos: 0, netoCentavos: 0, tickets: 0, cortes: 0, diasSinCerrar: 0, ...x,
})

describe('la marca del día sale de la API, no de los montos', () => {
  it('con efectivo cobrado y `diasSinCerrar` en 0 (antes del primer cierre) no dice «Sin cerrar»', () => {
    expect(corteDelDia(fila('2026-12-04', { efectivoCentavos: 100, cobradoCentavos: 100, gastosCentavos: 50, tickets: 1 }), HOY)).toBeNull()
  })
  it('un día con solo una devolución en efectivo, o con un ticket en $0, sí lo dice si la API lo cuenta', () => {
    expect(corteDelDia(fila('2026-12-04', { devolucionesCentavos: 35000, netoCentavos: -35000, diasSinCerrar: 1 }), HOY)).toBe('Sin cerrar')
    const enCero = fila('2026-12-04', { diasSinCerrar: 1 })
    expect([corteDelDia(enCero, HOY), sinMovimiento(enCero)]).toEqual(['Sin cerrar', false])
  })
  it('cerrado, en curso y sin nada', () => {
    expect([corteDelDia(fila(HOY, { cortes: 1 }), HOY), corteDelDia(fila(HOY), HOY), corteDelDia(fila('2026-12-13'), HOY)]).toEqual(['Cerrado', 'En curso', null])
  })
})

describe('textos', () => {
  it('«con efectivo», en singular y en plural', () => {
    expect([diasSinCerrar(1), diasSinCerrar(12)]).toEqual(['1 día con efectivo sin cerrar', '12 días con efectivo sin cerrar'])
  })
  it('montos: menos tipográfico, cero sin signo y nulo con raya', () => {
    expect([monto(-150050), monto(0), montoORaya(null), montoORaya(0)]).toEqual(['−$1,500.50', '$0.00', '—', '$0.00'])
    expect(efectoDeLosCambios(-60000)).toMatch(/^: −\$600\.00 en efectivo\./)
    expect(efectoDeLosCambios(4550)).toMatch(/^: \+\$45\.50 en efectivo\./)
  })
  it('lo guardado al cerrar', () => {
    expect([0, 1, 10].map((diasCerrados) => loGuardado({ diasCerrados, cortesCorregidos: 0, cambioDesdeAntes: false }))).toEqual(['Sin días cerrados: no hay retiros ni diferencias que mostrar.', 'Lo que se guardó al cerrar un día.', 'Lo que se guardó al cerrar 10 días.'])
  })
  it('spec 057: con cortes corregidos y con uno de antes del periodo salen las dos frases; de las cifras, solo las que cambiaron', () => {
    const c = { cortesCorregidos: 3, cambioDesdeAntes: true }
    expect(loGuardado({ diasCerrados: 10, ...c })).toBe('Retiros y diferencias de 10 días, ya con las correcciones.')
    expect(queSeCorrigio(c, 'mes')).toBe('3 cortes corregidos. Cambió por una corrección de un corte anterior a este mes.')
    expect(queSeCorrigio({ cortesCorregidos: 0, cambioDesdeAntes: true }, 'anio')).toBe('Cambió por una corrección de un corte anterior a este año.')
    const eran = (faltantesAlCerrarCentavos: number | null, sobrantesAlCerrarCentavos: number | null) => comoEran({ faltantesCentavos: 5000, sobrantesCentavos: 2000, faltantesAlCerrarCentavos, sobrantesAlCerrarCentavos })
    expect([eran(null, null), eran(5000, 0), eran(55000, 0)]).toEqual([null, 'Al cerrar, los sobrantes eran $0.00.', 'Al cerrar, los faltantes eran $550.00 y los sobrantes eran $0.00.'])
    expect(efectoDeLosCambios(4550, true)).toContain('no cambian por esto.')
  })
  it('el rango de fechas, también el primer día del periodo', () => {
    expect(rango({ tipo: 'mes', desde: '2026-12-01', hasta: HOY })).toBe('1 al 14 dic 2026')
    expect(rango({ tipo: 'anio', desde: '2026-01-01', hasta: HOY })).toBe('1 ene al 14 dic 2026')
    expect(rango({ tipo: 'mes', desde: '2026-12-01', hasta: '2026-12-01' })).toBe('1 dic 2026')
  })
  it('periodos: mover cruza de año y solo se acepta lo que acepta la API', () => {
    expect([PERIODO.mes.mover('2026-12', 1), PERIODO.mes.mover('2026-01', -1), PERIODO.anio.mover('2026', 1)]).toEqual(['2027-01', '2025-12', '2027'])
    expect(['2026-12', '2026-13', '2026-1', '0026-12', ''].map((p) => PERIODO.mes.valido.test(p))).toEqual([true, false, false, false, false])
  })
})

describe('renglones', () => {
  const meses = Array.from({ length: 12 }, (_, i) => fila(`2026-${String(i + 1).padStart(2, '0')}`, i >= 9 ? { tickets: 1, cobradoCentavos: 100 } : {}))
  it('lo anterior a los datos va en un renglón', () => {
    const { antes, filas } = separarFilas({ tipo: 'anio', datosDesde: '2026-10-15', filas: meses })
    expect([antes, filas.map((f) => f.clave)]).toEqual(['Enero a septiembre', ['2026-10', '2026-11', '2026-12']])
    const dias = ['01', '02', '03', '04', '05'].map((d) => fila(`2026-10-${d}`))
    expect(separarFilas({ tipo: 'mes', datosDesde: '2026-10-05', filas: dias }).antes).toBe('1 al 4')
    expect(separarFilas({ tipo: 'mes', datosDesde: '2026-10-02', filas: dias }).antes).toBe('jue 1')
  })
  it('nunca esconde un renglón con algo, aunque sea anterior a `datosDesde`', () => {
    const { antes, filas } = separarFilas({ tipo: 'mes', datosDesde: '2026-10-03', filas: [fila('2026-10-01'), fila('2026-10-02', { cortes: 1 }), fila('2026-10-03')] })
    expect([antes, filas.length]).toEqual(['jue 1', 2])
  })
  it('con empate, el primero es el de más cobro', () => {
    expect(conMasCobro([fila('2026-12-01', { cobradoCentavos: 5 }), fila('2026-12-02', { cobradoCentavos: 9 }), fila('2026-12-03', { cobradoCentavos: 9 })])?.clave).toBe('2026-12-02')
  })
})
