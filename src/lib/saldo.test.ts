import { describe, expect, it } from 'vitest'
import { cuentaConSaldo } from './saldo'

describe('cuentaConSaldo (spec 043): $600, $500 y $300 contra $500', () => {
  const v = (porCobrarCentavos: number, porDevolverCentavos: number, saldoAFavorCentavos = 50000) => ({ porCobrarCentavos, porDevolverCentavos, saldoAFavorCentavos })
  it('lo que diga la API', () => {
    expect(cuentaConSaldo(v(10000, 0))).toEqual({ aFavor: 50000, porCobrar: 10000, porDevolver: 0 })
    expect(cuentaConSaldo(v(0, 0))).toEqual({ aFavor: 50000, porCobrar: 0, porDevolver: 0 })
    expect(cuentaConSaldo(v(0, 20000))).toEqual({ aFavor: 50000, porCobrar: 0, porDevolver: 20000 })
  })
  it('un cobro normal, o sin saldo, no lleva cuenta', () => {
    expect(cuentaConSaldo({})).toBeNull()
    expect(cuentaConSaldo(undefined)).toBeNull()
    expect(cuentaConSaldo(v(60000, 0, 0))).toBeNull()
  })
})
