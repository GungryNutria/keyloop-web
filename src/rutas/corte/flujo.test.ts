import { describe, expect, it } from 'vitest'
import { filasDelFlujo } from './CapturaDelCierre'
import type { CierreDia } from './cierre'

// Review W4 (spec 019, UX-7): "− Reembolsos en efectivo" siempre en el flujo de /corte, también en $0.00, y solo el efectivo resta.
const dia: CierreDia = {
  fecha: '2026-12-14', hoy: '2026-12-14', estado: 'abierto', requiereSaldoInicial: false,
  saldoInicial: { centavos: 421530, origen: 'arrastre', desdeCierre: '2026-12-13', diasSinCerrar: [] },
  efectivoCobradoCentavos: 685000, gastosEfectivoCentavos: 232550, reembolsosEfectivoCentavos: 0, reembolsos: [], esperadoCentavos: 873980,
  ticketsEfectivo: 9, gastosRegistrados: 3, gastosCancelados: 1, cierre: null, movimientosPosteriores: [], efectoPosteriorCentavos: 0,
  saldoConMovimientosCentavos: null, ajustePendiente: null, esUltimoCierre: false, ultimoCierreFecha: '2026-12-13', primerCierreFecha: '2026-10-01',
}
const reembolso = (id: string, metodo: 'efectivo' | 'transferencia', montoCentavos: number, concepto: string) => ({
  id, en: '2026-12-14T22:10:00.000Z', hora: '16:10', concepto, titularNombre: 'María Ejemplo', autorizoPor: { id: 'u3', nombre: 'super.norte' }, metodo, montoCentavos, ticketFolios: [100],
})

describe('fila de reembolsos del flujo', () => {
  it('sin reembolsos se ve en $0.00 con "Sin reembolsos", entre gastos y esperado', () => {
    const filas = filasDelFlujo(dia, null)
    expect(filas.map((f) => f.clave)).toEqual(['saldoInicial', 'efectivo', 'gastos', 'reembolsos', 'esperado'])
    expect(filas[3]).toMatchObject({ operador: '−', concepto: 'Reembolsos en efectivo', sub: 'Sin reembolsos', monto: 0 })
  })
  it('la sublínea cuenta solo los de efectivo; la transferencia no sale de la caja', () => {
    const d = { ...dia, reembolsosEfectivoCentavos: 120000, reembolsos: [reembolso('r1', 'efectivo', 120000, 'Suspensión del TAG 10000001'), reembolso('r2', 'transferencia', 90000, 'Suspensión de la casa UNO-A-101')] }
    expect(filasDelFlujo(d, null)[3]).toMatchObject({ sub: '1 reembolso · suspensión del TAG 10000001', monto: 120000 })
  })
})
