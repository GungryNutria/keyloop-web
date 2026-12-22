import { describe, expect, it } from 'vitest'
import { etiquetaDeCobranza, SUSPENDIDO_AUTOMATICO, suspendidoVigente, suspensionAutomatica, textoDeCobranza } from './estadoCobranza'

describe('etiquetaDeCobranza (spec 017, UX-W2-1; spec 019, UX-1)', () => {
  it.each([
    ['OK', null, 'ok', 'Al corriente'],
    ['AVISAR', null, 'ok', 'Al corriente'],
    ['MOROSO', null, 'ok', 'Al corriente'],
    ['SUSPENDER', 'SUSPENDIDO', 'suspenderMoroso', 'Moroso'],
    ['SUSPENDER', 'MOROSO', 'suspenderMoroso', 'Moroso'],
    ['SIN_PAGO', null, 'sinPago', 'Sin pagos'],
  ] as const)('%s + %s → %s "%s"', (estado, suspension, clave, texto) => {
    expect(etiquetaDeCobranza(estado, suspension)).toEqual({ clave, texto })
  })

  it('SUSPENDER sin suspension (nula o ausente, el antiguo "Fuera del panel") también es Moroso (decisión del Chief, 2026-12-18)', () => {
    expect(etiquetaDeCobranza('SUSPENDER', null)).toEqual({ clave: 'suspenderMoroso', texto: 'Moroso' })
    expect(etiquetaDeCobranza('SUSPENDER')).toEqual({ clave: 'suspenderMoroso', texto: 'Moroso' })
  })

  it('spec 019 (P1): "Por vencer" y "Por pagar" ya no se dicen; sin suspensión vigente ningún estado se dice "Suspendido" ni "Fuera del panel"', () => {
    const textos = (['OK', 'AVISAR', 'MOROSO', 'SUSPENDER', 'SIN_PAGO'] as const).flatMap((e) => [undefined, null, 'SUSPENDIDO', 'MOROSO'].map((s) => textoDeCobranza(e, s as never)))
    for (const t of textos) expect(t).not.toMatch(/Suspendid|Fuera del panel|Por vencer|Por pagar/)
  })

  it('spec 019: la suspensión vigente manda sobre el enum, con su mes o sin él', () => {
    for (const e of ['OK', 'MOROSO', 'SUSPENDER', 'SIN_PAGO']) {
      expect(etiquetaDeCobranza(e, null, { desde: '2026-10' })).toEqual({ clave: 'suspendido', texto: 'Suspendido desde oct 2026' })
      expect(etiquetaDeCobranza(e, null, { desde: null })).toEqual({ clave: 'suspendido', texto: 'Suspendido' })
    }
  })

  it('spec 019: solo la suspensión vigente cuenta (una nula o que no ha empezado no cambia la etiqueta)', () => {
    expect(suspendidoVigente({ desde: '2026-12', vigente: true })).toEqual({ desde: '2026-12' })
    expect(suspendidoVigente({ desde: '2027-01', vigente: false })).toBeNull()
    expect(suspendidoVigente(null)).toBeNull()
    expect(textoDeCobranza('OK', null, suspendidoVigente({ desde: '2027-01', vigente: false }))).toBe('Al corriente')
  })

  it('ningún texto es un código de la API', () => {
    const textos = (['OK', 'AVISAR', 'MOROSO', 'SUSPENDER', 'SIN_PAGO'] as const).flatMap((e) => [null, 'SUSPENDIDO', 'MOROSO'].map((s) => textoDeCobranza(e, s as never)))
    for (const t of textos) expect(t).not.toMatch(/^(OK|AVISAR|MOROSO|SUSPENDER|SIN[ _]PAGO)$/)
  })
})

describe('suspensión automática (spec 027)', () => {
  const auto = { desde: '2026-12', vigente: true, adeudoPrevio: null, automatica: true }
  it('la ficha del panel la nombra; las demás vistas siguen con "Suspendido desde"', () => {
    expect(suspendidoVigente(auto, true)).toEqual({ desde: '2026-12', automatica: true })
    expect(suspendidoVigente(auto)).toEqual({ desde: '2026-12' })
    expect(textoDeCobranza('SIN_PAGO', null, suspendidoVigente(auto, true))).toBe(SUSPENDIDO_AUTOMATICO)
    expect(textoDeCobranza('SIN_PAGO', null, suspendidoVigente(auto))).toBe('Suspendido desde dic 2026')
    expect(etiquetaDeCobranza('SIN_PAGO', null, suspendidoVigente(auto, true)).clave).toBe('suspendido')
  })
  it('la manual no cambia con `conAutomatica`', () => {
    expect(textoDeCobranza('OK', null, suspendidoVigente({ ...auto, automatica: false }, true))).toBe('Suspendido desde dic 2026')
  })
  it('solo cuenta la vigente', () => {
    expect(suspensionAutomatica(auto)).toBe(true)
    expect(suspensionAutomatica({ ...auto, vigente: false })).toBe(false)
    expect(suspensionAutomatica({ ...auto, automatica: false })).toBe(false)
    expect(suspensionAutomatica(null)).toBe(false)
  })
})
