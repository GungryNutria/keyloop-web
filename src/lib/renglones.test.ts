import { describe, expect, it } from 'vitest'
import type { components } from '../api/tipos'
import { textoDeRenglon } from './renglones'

const porta = (cantidad: number, cantidadRegalo: number): components['schemas']['RenglonVistaDto'] => ({
  tipo: 'porta_tag', tagId: null, numero: null, sinNumero: false, desdeMes: null, hastaMes: null, mesesCubiertos: null, mesesCobrados: null, mesesRegalo: 0, cantidadRegalo,
  vigenteHasta: null, cantidad, precioUnitarioCentavos: 3000, importeCentavos: cantidadRegalo ? 0 : cantidad * 3000,
})

describe('renglón del porta TAG (spec 033)', () => {
  it('regalado: «(promo)», con las piezas si son varias', () => {
    expect(textoDeRenglon(porta(1, 1))).toBe('Porta tag (promo)')
    expect(textoDeRenglon(porta(2, 2))).toBe('Porta tag × 2 (promo)')
  })

  it('cobrado: con las piezas si son varias (spec 040, A3)', () => {
    expect(textoDeRenglon(porta(1, 0))).toBe('Porta tag')
    expect(textoDeRenglon(porta(3, 0))).toBe('Porta tag × 3')
  })
})
