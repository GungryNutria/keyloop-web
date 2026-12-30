import { describe, expect, it } from 'vitest'
import { ErrorDeApi } from '../api/errores'
import { faltaEfectivo } from './efectivo'

const GASTO = 'No hay suficiente efectivo en la caja para este gasto. Un administrador puede meter dinero con «Meter o quitar dinero hoy».'
const error = (detalles?: Record<string, unknown>, codigo = 'EFECTIVO_INSUFICIENTE') => new ErrorDeApi(422, { codigo, mensaje: GASTO, detalles })
const DETALLES = { maximoCentavos: 259000, cierreFecha: '2026-12-28' }

describe('faltaEfectivo (SCRUM-79)', () => {
  it('al administrador, cuánto hay y el enlace al último corte', () => {
    expect(faltaEfectivo(error(DETALLES), true)).toEqual({
      titulo: 'No hay suficiente efectivo en la caja para este gasto.', hay: 259000, detalle: 'Un administrador puede meter dinero con «Meter o quitar dinero hoy».',
      enlace: { texto: 'Ir al corte del lun 28 dic 2026', a: '/corte?dia=2026-12-28' },
    })
  })
  it('al supervisor, sin enlace; al cajero, tampoco la cifra', () => {
    expect(faltaEfectivo(error(DETALLES), false)).toMatchObject({ hay: 259000, enlace: null })
    expect(faltaEfectivo(error(), false)).toMatchObject({ hay: null, enlace: null })
  })
  it('$0 también es una cifra, y sin cortes se vuelve a contar', () => {
    expect(faltaEfectivo(error({ maximoCentavos: 0, cierreFecha: null }), true)).toMatchObject({ hay: 0, enlace: { a: '/configuracion/caja' } })
  })
  it('SCRUM-82: sin configurar, el enlace es del administrador y la transferencia solo se ofrece al devolver', () => {
    expect(faltaEfectivo(error(undefined, 'CAJA_SIN_CONFIGURAR'), true)).toMatchObject({ detalle: 'Primero cuenta con cuánto dinero empieza la caja.', enlace: { a: '/configuracion/caja' } })
    const devolver = new ErrorDeApi(422, { codigo: 'CAJA_SIN_CONFIGURAR', mensaje: 'Para devolver en efectivo… También puedes devolver por transferencia.' })
    expect(faltaEfectivo(devolver, false)).toMatchObject({ detalle: 'Pídele a un administrador que ponga con cuánto dinero empieza la caja. También puedes devolver por transferencia.', enlace: null })
  })
  it('otro error no es suyo', () => {
    expect(faltaEfectivo(error(undefined, 'DIA_CERRADO'), true)).toBeNull()
    expect(faltaEfectivo(new Error('x'), true)).toBeNull()
  })
})
