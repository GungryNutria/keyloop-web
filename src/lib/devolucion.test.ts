import { describe, expect, it } from 'vitest'
import { detalleDeDevolucion, ESTADO_DEVOLUCION, estadoDeLaCaja, NOTA_DEVOLUCION, notaDeDevolucion, queDeLaCaja, ticketDeDevolucion, totalReembolsado } from './devolucion'

// T-0 019 (diseño 019-devoluciones, frames 04 a 07). Datos ficticios; hoy, 20 dic 2026 (America/Monterrey, UTC−6).

describe('«Mis solicitudes»: el bloque del reembolso aprobado', () => {
  it('estados con texto (Pendiente / Devuelta / Retenida)', () => expect(ESTADO_DEVOLUCION).toEqual({ pendiente: 'Pendiente', hecha: 'Devuelta', retenida: 'Retenida' }))
  it('folio nulo → «—»', () => {
    expect(ticketDeDevolucion(1342)).toBe('Ticket 1342')
    expect(ticketDeDevolucion(null)).toBe('Ticket —')
  })
  it('la caja: método y hora; el efectivo salió, la transferencia se registró', () => {
    expect(queDeLaCaja({ metodo: 'efectivo', en: '2026-12-20T22:10:00.000Z' })).toBe('Efectivo · 20 dic 2026, 16:10')
    expect(estadoDeLaCaja('efectivo')).toBe('Salió de la caja')
    expect(estadoDeLaCaja('transferencia')).toBe('Registrado')
  })
  it('total = caja + devoluciones', () => {
    expect(totalReembolsado(30000, [{ montoCentavos: 60000 }, { montoCentavos: 30000 }])).toBe(120000)
    expect(totalReembolsado(0, [])).toBe(0)
  })
  it('nota bajo cada estado', () => {
    expect(notaDeDevolucion({ estado: 'hecha', motivo: null, hechaEn: '2026-12-20T22:25:00.000Z' })).toBe('20 dic 2026, 16:25')
    expect(notaDeDevolucion({ estado: 'hecha', motivo: null, hechaEn: null })).toBeNull()
    expect(notaDeDevolucion({ estado: 'pendiente', motivo: null, hechaEn: null })).toBe('Falta que se haga. Un supervisor la sigue en Pagos en línea.')
    const fin = ', así que no se devolvió por el sistema. Lo resuelve un supervisor con Openpay; no se devuelve en efectivo.'
    expect(notaDeDevolucion({ estado: 'retenida', motivo: 'CONTRACARGO', hechaEn: null })).toBe(`El banco abrió un contracargo de este cobro${fin}`)
    expect(notaDeDevolucion({ estado: 'retenida', motivo: 'REEMBOLSADO_FUERA', hechaEn: null })).toBe(`Openpay muestra una devolución de este cobro que no hizo el sistema${fin}`)
    expect(notaDeDevolucion({ estado: 'retenida', motivo: 'REEMBOLSO_FALLIDO', hechaEn: null })).toBe(`Openpay no aceptó la devolución${fin}`)
    expect(notaDeDevolucion({ estado: 'retenida', motivo: null, hechaEn: null })).toBe(`Algo no cuadró en Openpay${fin}`)
    // Sirve para los dos medios: la solicitud no dice con cuál se pagó.
    expect(NOTA_DEVOLUCION).toMatch(/por SPEI se lo transfiere la oficina; lo pagado con tarjeta vuelve a la misma tarjeta/)
  })
})

describe('«Pagos en línea»: la nota junto a cada devolución', () => {
  const d = { estado: 'pendiente' as const, motivo: null, intentos: 0, creadaEn: '2026-12-17T18:00:00.000Z', hechaEn: null }
  it('pendiente: intentos o desde cuándo', () => {
    expect(detalleDeDevolucion({ ...d, intentos: 3 })).toBe('3 intentos')
    expect(detalleDeDevolucion({ ...d, intentos: 1 })).toBe('1 intento')
    expect(detalleDeDevolucion(d)).toBe('desde 17 dic')
    // La fecha va en la zona de la privada: las 03:00 UTC del 18 son el 17 en Monterrey.
    expect(detalleDeDevolucion({ ...d, creadaEn: '2026-12-18T03:00:00.000Z' })).toBe('desde 17 dic')
  })
  it('hecha: el día; retenida: por qué', () => {
    expect(detalleDeDevolucion({ ...d, estado: 'hecha', hechaEn: '2026-11-02T18:00:00.000Z' })).toBe('2 nov')
    expect(detalleDeDevolucion({ ...d, estado: 'hecha' })).toBe('')
    expect(detalleDeDevolucion({ ...d, estado: 'retenida', motivo: 'CONTRACARGO' })).toBe('contracargo')
    expect(detalleDeDevolucion({ ...d, estado: 'retenida', motivo: 'REEMBOLSO_FALLIDO' })).toBe('2.ª parcial')
    expect(detalleDeDevolucion({ ...d, estado: 'retenida', motivo: 'REEMBOLSADO_FUERA' })).toBe('fuera del sistema')
    expect(detalleDeDevolucion({ ...d, estado: 'retenida' })).toBe('se resuelve fuera')
  })
})
