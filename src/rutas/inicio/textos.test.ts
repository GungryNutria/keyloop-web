import { describe, expect, it } from 'vitest'
import type { CierreDia } from '../corte/cierre'
import type { ReportePeriodo } from '../reportes/periodo/textos'
import { FRASES, fraseDeReserva } from './frases'
import { cifrasDelResumen, notaDelSaldo, pendienteDeAlertas, pendienteDeCorte, pendienteDeSolicitudes } from './textos'

const saldo = (...fechas: string[]): CierreDia['saldoInicial'] => ({ centavos: 0, origen: 'arrastre', desdeCierre: '2026-12-20', diasSinCerrar: fechas.map((fecha) => ({ fecha, efectivoCentavos: 0, gastosCentavos: 0, netoCentavos: 0 })) })

describe('frase de reserva', () => {
  it('son 31, distintas, de una línea y de 10 a 120 caracteres', () => {
    expect(new Set(FRASES).size).toBe(31)
    for (const f of FRASES) expect(f).toMatch(/^.{10,120}$/)
  })
  it('sale del número de día módulo 31; sin hoy, la primera', () => {
    expect(fraseDeReserva('2026-12-01')).toBe(FRASES[1])
    expect(fraseDeReserva('2026-12-30')).toBe(FRASES[30])
    expect(fraseDeReserva('2026-12-31')).toBe(FRASES[0])
    expect(fraseDeReserva(undefined)).toBe(FRASES[0])
  })
})

describe('corte', () => {
  it('dice de dónde sale el saldo inicial', () => {
    expect(notaDelSaldo({ saldoInicial: saldo() })).toBe('Lo que quedó del último corte')
    expect(notaDelSaldo({ saldoInicial: saldo('2026-12-28') })).toBe('Último corte más 1 día sin cerrar')
    expect(notaDelSaldo({ saldoInicial: saldo('2026-12-27', '2026-12-28') })).toBe('Último corte más 2 días sin cerrar')
  })
  it('los días sin cerrar salen solo con el corte de hoy abierto y llevan al más antiguo', () => {
    const saldoInicial = saldo('2026-12-27', '2026-12-28')
    expect(pendienteDeCorte({ estado: 'abierto', saldoInicial })).toEqual({ a: '/corte?dia=2026-12-27', titulo: '2 días sin cerrar', detalle: 'dom 27 dic 2026, lun 28 dic 2026' })
    expect(pendienteDeCorte({ estado: 'cerrado', saldoInicial })).toBeNull()
    expect(pendienteDeCorte({ estado: 'abierto', saldoInicial: saldo() })).toBeNull()
    expect(pendienteDeCorte({ estado: 'abierto', saldoInicial: null })).toBeNull()
    expect(pendienteDeCorte(undefined)).toBeNull()
  })
})

describe('solicitudes y alertas', () => {
  const ahora = Date.parse('2026-12-29T12:00:00.000Z')
  const de = (creadaEn: string, autorizable = true) => ({ creadaEn, autorizable })
  it('cuenta solo las que puede autorizar y dice la más antigua', () => {
    expect(pendienteDeSolicitudes([de('2026-12-29T11:00:00.000Z'), de('2026-12-29T10:00:00.000Z'), de('2026-12-20T10:00:00.000Z', false)], ahora)).toEqual({ a: '/solicitudes', titulo: '2 solicitudes por autorizar', detalle: 'La más antigua es de hace 2 h' })
    expect(pendienteDeSolicitudes([de('2026-12-29T11:00:00.000Z')], ahora)).toMatchObject({ titulo: '1 solicitud por autorizar', detalle: 'Es de hace 1 h' })
    expect(pendienteDeSolicitudes([de('2026-12-29T11:00:00.000Z', false)], ahora)).toBeNull()
    expect(pendienteDeSolicitudes(undefined, ahora)).toBeNull()
  })
  it('alertas de pagos en línea', () => {
    expect(pendienteDeAlertas(1)).toMatchObject({ titulo: '1 alerta de pagos en línea', detalle: 'Falta resolverla' })
    expect(pendienteDeAlertas(2)).toMatchObject({ titulo: '2 alertas de pagos en línea', detalle: 'Falta resolverlas' })
    expect(pendienteDeAlertas(0)).toBeNull()
  })
})

describe('resumen', () => {
  // A propósito no cuadran: las cifras son las de la API, sin recalcular.
  const fila = { clave: '2026-12-03', cobradoCentavos: 5, gastosCentavos: 4, devolucionesCentavos: 3, netoCentavos: 2, tickets: 1 }
  const reporte = (hoy: string, reembolsos?: object) => ({ hoy, tickets: 77, filas: [fila], formaDePago: { granTotalCentavos: 111 }, resultados: { reembolsos, totalesColumna: [111, -22], granTotal: 99 } }) as unknown as ReportePeriodo
  it('toma los totales del mes y la fila de hoy', () => {
    expect(cifrasDelResumen(reporte('2026-12-03', { totalCentavos: -9 }))).toEqual({
      hoy: { cobrado: 5, gastos: 4, devoluciones: 3, neto: 2, tickets: 1 }, mes: { cobrado: 111, gastos: 22, devoluciones: 9, neto: 99, tickets: 77 },
    })
  })
  it('sin devoluciones, cero; sin la fila de hoy, no inventa ceros', () => {
    expect(cifrasDelResumen(reporte('2027-01-01'))).toMatchObject({ hoy: null, mes: { devoluciones: 0 } })
  })
})
