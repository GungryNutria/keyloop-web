import { describe, expect, it } from 'vitest'
import { etiquetaDeCobranza, textoDeCobranza } from './estadoCobranza'

describe('etiquetaDeCobranza (spec 017, UX-W2-1)', () => {
  it.each([
    ['OK', null, 'ok', 'Al corriente'],
    ['AVISAR', null, 'avisar', 'Por vencer'],
    ['MOROSO', null, 'moroso', 'Por pagar'],
    ['SUSPENDER', 'SUSPENDIDO', 'suspender', 'Suspendido'],
    ['SUSPENDER', 'MOROSO', 'suspenderMoroso', 'Moroso'],
    ['SIN_PAGO', null, 'sinPago', 'Sin pagos'],
  ] as const)('%s + %s → %s "%s"', (estado, suspension, clave, texto) => {
    expect(etiquetaDeCobranza(estado, suspension)).toEqual({ clave, texto })
  })

  it('SUSPENDER sin suspension (nula o ausente) es "Fuera del panel" con los colores de Suspendido, nunca un Suspendido adivinado', () => {
    expect(etiquetaDeCobranza('SUSPENDER', null)).toEqual({ clave: 'suspender', texto: 'Fuera del panel' })
    expect(etiquetaDeCobranza('SUSPENDER')).toEqual({ clave: 'suspender', texto: 'Fuera del panel' })
  })

  it('la suspension solo cuenta con SUSPENDER: un MOROSO del enum con suspension sigue siendo "Por pagar"', () => {
    expect(textoDeCobranza('MOROSO', 'MOROSO')).toBe('Por pagar')
  })

  it('ningún texto es un código de la API', () => {
    const textos = (['OK', 'AVISAR', 'MOROSO', 'SUSPENDER', 'SIN_PAGO'] as const).flatMap((e) => [null, 'SUSPENDIDO', 'MOROSO'].map((s) => textoDeCobranza(e, s as never)))
    for (const t of textos) expect(t).not.toMatch(/^(OK|AVISAR|MOROSO|SUSPENDER|SIN[ _]PAGO)$/)
  })
})
