import { describe, expect, it } from 'vitest'
import { cobradoEnLinea, etiquetaDeMetodo } from './metodoPago'

describe('método de pago del panel (spec 020 F2, T-7, AC-25)', () => {
  it('«En línea» se distingue de «Tarjeta» de la caja', () => {
    expect(etiquetaDeMetodo('en_linea')).toBe('En línea')
    expect(etiquetaDeMetodo('tarjeta')).toBe('Tarjeta')
    expect(etiquetaDeMetodo('efectivo')).toBe('Efectivo')
    expect(etiquetaDeMetodo('transferencia')).toBe('Transferencia')
  })
  it('un método desconocido sale tal cual', () => {
    expect(etiquetaDeMetodo('cheque')).toBe('cheque')
  })
  it('sin cajero solo cuando lo cobró el sistema (la pasarela)', () => {
    expect(cobradoEnLinea({ autor: 'sistema' })).toBe(true)
    expect(cobradoEnLinea({ autor: 'usuario' })).toBe(false)
  })
})
