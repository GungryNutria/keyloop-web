import { describe, expect, it } from 'vitest'
import { filasDelFlujo } from './DiaAbierto'
import type { CierreDia } from './cierre'

// Review W4 (spec 019, UX-7) y spec 043: "− Devoluciones en efectivo" siempre en el flujo de /corte, también en $0.00, y solo el efectivo resta.
const dia: CierreDia = {
  fecha: '2026-12-14', hoy: '2026-12-14', estado: 'abierto', requiereSaldoInicial: false, saldoInicialCorregido: null,
  saldoInicial: { centavos: 421530, origen: 'arrastre', desdeCierre: '2026-12-13', diasSinCerrar: [] },
  efectivoCobradoCentavos: 685000, gastosEfectivoCentavos: 232550, reembolsosEfectivoCentavos: 0, reembolsos: [], esperadoCentavos: 873980,
  ticketsEfectivo: 9, gastosRegistrados: 3, gastosCancelados: 1, cierre: null, movimientosPosteriores: [], efectoPosteriorCentavos: 0,
  saldoConMovimientosCentavos: null, efectivoPosteriorCentavos: 0, ajustePendiente: null, esUltimoCierre: false, ultimoCierreFecha: '2026-12-13', primerCierreFecha: '2026-10-01',
  ticketsConSaldo: [], dineroRetenido: [], anuladosSinAutorizacion: { filas: [], porUsuario: [], total: { veces: 0, devueltoCentavos: 0, cobradoCentavos: 0 } },
}
const reembolso = (id: string, metodo: 'efectivo' | 'transferencia', montoCentavos: number, concepto: string) => ({
  id, tipo: 'suspension' as const, ticketFecha: null, en: '2026-12-14T22:10:00.000Z', hora: '16:10', concepto, titularNombre: 'María Ejemplo', autorizoPor: { id: 'u3', nombre: 'super.norte' }, metodo, montoCentavos, ticketFolios: [100],
})

describe('fila de devoluciones del flujo', () => {
  it('sin devoluciones se ve en $0.00 con "Sin devoluciones", entre gastos y esperado', () => {
    const filas = filasDelFlujo(dia)
    expect(filas.map((f) => f.clave)).toEqual(['saldoInicial', 'efectivo', 'gastos', 'reembolsos', 'esperado'])
    expect(filas[3]).toMatchObject({ operador: '−', concepto: 'Devoluciones en efectivo', sub: 'Sin devoluciones', monto: 0 })
  })
  it('la sublínea cuenta solo los de efectivo; la transferencia no sale de la caja', () => {
    const d = { ...dia, reembolsosEfectivoCentavos: 120000, reembolsos: [reembolso('r1', 'efectivo', 120000, 'Suspensión del TAG 10000001'), reembolso('r2', 'transferencia', 90000, 'Suspensión de la casa UNO-A-101')] }
    expect(filasDelFlujo(d)[3]).toMatchObject({ sub: '1 devolución · suspensión del TAG 10000001', monto: 120000 })
  })
  it('spec 043 (frame 16): dice de qué ticket es la devolución y cuánto entró con el que usó el saldo', () => {
    const d: CierreDia = {
      ...dia, reembolsosEfectivoCentavos: 4000,
      reembolsos: [{ ...reembolso('r1', 'efectivo', 4000, 'Anulación del ticket 120'), tipo: 'anulacion', ticketFolios: [120], ticketFecha: '2026-12-13' }],
      ticketsConSaldo: [
        { folio: 121, metodo: 'efectivo', entroCentavos: 10000, totalCentavos: 60000, saldoCentavos: 50000, sustituyeFolio: 120 },
        { folio: 122, metodo: 'transferencia', entroCentavos: 5000, totalCentavos: 9000, saldoCentavos: 4000, sustituyeFolio: 119 },
        { folio: 123, metodo: 'efectivo', entroCentavos: 0, totalCentavos: 9000, saldoCentavos: 9000, sustituyeFolio: 118 },
      ],
    }
    const filas = filasDelFlujo(d)
    expect(filas[3]!.sub).toBe('1 devolución · ticket 120, cobrado el 13 dic')
    expect(filas[1]!.sub).toBe('9 tickets en efectivo · el 121 cuenta solo lo que entró: $100.00')
  })
})
