import { describe, expect, it } from 'vitest'
import { porQueNoSeReactiva, textoReactivar } from './reactivar'

const PERIODO = '2026-12'

describe('textoReactivar (spec 017, UX-W3-3)', () => {
  it('pagado antes del periodo en curso: vuelve con su adeudo y no entra hasta que se cobre', () => {
    expect(textoReactivar({ tag: { pagadoHasta: '2026-06', estadoCobranza: 'SUSPENDER' }, periodoEnCurso: PERIODO })).toEqual({
      parrafo: 'Vuelve a quedar activo, con su adeudo: está pagado hasta jun 2026, así que debe desde jul 2026, incluidos los meses que estuvo cancelado.',
      nota: 'No entra en la carga al panel hasta que se cobre.',
      notaResto: 'Si hay que perdonar meses, aplica un descuento al cobrar.',
    })
  })

  it('debe el periodo pero aún está en los días para pagar (Por pagar): avisa del adeudo y dice que entra', () => {
    const t = textoReactivar({ tag: { pagadoHasta: '2026-11', estadoCobranza: 'MOROSO' }, periodoEnCurso: PERIODO })
    expect(t.parrafo).toContain('debe desde dic 2026')
    expect(t.nota).toBe('Entra en la siguiente carga al panel.')
    expect(t.notaResto).toBe('Si hay que perdonar meses, aplica un descuento al cobrar.')
  })

  it('sin pagos', () => {
    expect(textoReactivar({ tag: { pagadoHasta: null, estadoCobranza: 'SIN_PAGO' }, periodoEnCurso: PERIODO })).toEqual({
      parrafo: 'Vuelve a quedar activo, sin pagos.',
      nota: 'No entra en la carga al panel hasta que se cobre.',
      notaResto: 'Si hay que perdonar meses, aplica un descuento al cobrar.',
    })
  })

  it('pagado hasta el periodo en curso o después: entra en la siguiente carga, sin nota de descuento', () => {
    for (const pagadoHasta of ['2026-12', '2027-03']) {
      expect(textoReactivar({ tag: { pagadoHasta, estadoCobranza: 'OK' }, periodoEnCurso: PERIODO })).toEqual({
        parrafo: `Vuelve a quedar activo: está pagado hasta ${pagadoHasta === '2026-12' ? 'dic 2026' : 'mar 2027'}.`,
        nota: 'Entra en la siguiente carga al panel.',
        notaResto: '',
      })
    }
  })

  it('privada por casa (D-9): el pagado y la nota salen de la casa, no del TAG', () => {
    const tag = { pagadoHasta: '2026-01', estadoCobranza: 'SUSPENDER' }
    expect(textoReactivar({ tag, casa: { clave: 'CR-114', pagadoHasta: '2027-01', estadoCobranza: 'OK' }, periodoEnCurso: PERIODO })).toEqual({
      parrafo: 'Vuelve a quedar activo con la cuota de su casa CR-114, pagada hasta ene 2027.',
      nota: 'Entra en la siguiente carga al panel.',
      notaResto: '',
    })
    const sinPagos = textoReactivar({ tag, casa: { clave: 'CR-114', pagadoHasta: null, estadoCobranza: 'SIN_PAGO' }, periodoEnCurso: PERIODO })
    expect(sinPagos.parrafo).toBe('Vuelve a quedar activo con la cuota de su casa CR-114, sin pagos.')
    expect(sinPagos.nota).toBe('No entra en la carga al panel hasta que se cobre.')
  })
})

describe('textoReactivar con un TAG sin cobro (review de W-3, N2)', () => {
  it('texto neutro: sin adeudo ni descuento, aunque su pagado sea viejo', () => {
    expect(textoReactivar({ tag: { pagadoHasta: '2026-01', estadoCobranza: 'OK', sinCobro: true }, periodoEnCurso: PERIODO })).toEqual({
      parrafo: 'Vuelve a quedar activo, sin cobro.',
      nota: 'Entra en la siguiente carga al panel.',
      notaResto: '',
    })
  })
})

describe('textoReactivar de un padre con el acceso suspendido (spec 028)', () => {
  it('el que entraría, entra al reabrir; el que debe conserva su propio motivo', () => {
    expect(textoReactivar({ tag: { pagadoHasta: '2027-03', estadoCobranza: 'OK' }, periodoEnCurso: PERIODO, sinAcceso: true }).nota).toBe('Entra al reabrir el acceso de padres.')
    expect(textoReactivar({ tag: { pagadoHasta: '2026-06', estadoCobranza: 'SUSPENDER' }, periodoEnCurso: PERIODO, sinAcceso: true }).nota).toBe('No entra en la carga al panel hasta que se cobre.')
  })
})

describe('porQueNoSeReactiva (UX-W3-2)', () => {
  it('repuesto, anulado o reactivable', () => {
    expect(porQueNoSeReactiva('REPUESTO')).toBe('Lo reemplazó otro TAG: no se reactiva.')
    expect(porQueNoSeReactiva('REASIGNADO')).toBe('Se devolvió, se bloqueó o ya lo tiene otra persona.')
    expect(porQueNoSeReactiva('ANULADO')).toBe('Su ticket se anuló: no se reactiva.')
    expect(porQueNoSeReactiva(null)).toBeNull()
  })
})
