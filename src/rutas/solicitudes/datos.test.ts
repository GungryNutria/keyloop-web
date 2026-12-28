import { describe, expect, it } from 'vitest'
import { hace, quedaronSuspendidos, textoDeRegreso, textoDeRegresoDeCasa, textosDeRegreso } from './datos'

describe('hace', () => {
  const ahora = Date.parse('2026-12-05T20:00:00Z')
  it('dice minutos, horas y días', () => {
    expect(hace('2026-12-05T19:48:00Z', ahora)).toBe('hace 12 min')
    expect(hace('2026-12-05T19:00:00Z', ahora)).toBe('hace 1 h')
    expect(hace('2026-12-03T20:00:00Z', ahora)).toBe('hace 2 d')
  })
  it('lo reciente es "hace un momento"', () => {
    expect(hace('2026-12-05T19:59:40Z', ahora)).toBe('hace un momento')
  })
})

describe('textoDeRegreso (REQ-29)', () => {
  it('dice qué pasará con cada TAG al anular', () => {
    expect(textoDeRegreso({ tagId: 'a', numero: '10000777', pagadoHasta: '2026-10', efecto: 'se_cancela', estadoAdminNuevo: 'cancelado', suspendidoDesde: null })).toBe('10000777 se cancelará')
    expect(textoDeRegreso({ tagId: 'b', numero: '10000002', pagadoHasta: '2026-09', efecto: 'vuelve_a_estado', estadoAdminNuevo: 'activo', suspendidoDesde: null })).toBe('10000002 vuelve a activo con pagado hasta sep 2026')
    // Spec 041: se repuso y ya no es de esta persona.
    expect(textoDeRegreso({ tagId: 'b', numero: '10000002', pagadoHasta: '2026-09', efecto: 'no_regresa', estadoAdminNuevo: 'cancelado', suspendidoDesde: null })).toBe('10000002 no regresa: ya no es de esta persona')
    expect(textoDeRegreso({ tagId: 'c', numero: '10000001', pagadoHasta: null, efecto: 'regresa_pagado', estadoAdminNuevo: null, suspendidoDesde: null })).toBe('10000001 regresa a pagado hasta sin pago')
    // Spec 036: el que ese ticket reactivó vuelve a quedar suspendido.
    expect(textoDeRegreso({ tagId: 'c', numero: '10000001', pagadoHasta: '2026-09', efecto: 'regresa_pagado', estadoAdminNuevo: null, suspendidoDesde: '2026-10' })).toBe('10000001 vuelve a quedar suspendido desde oct 2026')
  })
})

describe('textoDeRegresoDeCasa (spec 008, R-6, y spec 036)', () => {
  const casa = { unidadId: 'u1', clave: 'UNO-A-102', pagadoHasta: '2026-11', suspendidoDesde: null }
  const tag = { tagId: 'c', numero: '10000001', pagadoHasta: '2026-09', efecto: 'regresa_pagado' as const, estadoAdminNuevo: null, suspendidoDesde: '2026-10' }
  it('la casa regresa con su cuota y sus TAGs con ella; sin cuota no dice nada', () => {
    expect(textoDeRegresoDeCasa(casa)).toBe('La casa UNO-A-102 regresa a pagado hasta nov 2026 y sus TAGs con ella.')
    expect(textoDeRegresoDeCasa({ ...casa, clave: 'ROB-B-204', pagadoHasta: null })).toBe('La casa ROB-B-204 queda sin pagos y sus TAGs con ella.')
    expect(textoDeRegresoDeCasa({ ...casa, suspendidoDesde: '2026-10' })).toBe('La casa UNO-A-102 vuelve a quedar suspendida desde oct 2026 y sus TAGs con ella.')
    expect(textoDeRegresoDeCasa(null)).toBeNull()
  })
  it('lo que quedó suspendido: la casa sin repetir sus TAGs, o cada TAG', () => {
    expect(quedaronSuspendidos({ regresos: [tag], regresoCasa: { ...casa, suspendidoDesde: '2026-10' } })).toEqual([{ tipo: 'casa', clave: 'UNO-A-102', tags: 0 }])
    expect(quedaronSuspendidos({ regresos: [tag, { ...tag, numero: '10000002', suspendidoDesde: null }], regresoCasa: null })).toEqual([{ tipo: 'tag', numero: '10000001' }])
    expect(textosDeRegreso({ regresos: [tag], regresoCasa: casa })).toHaveLength(2)
    // La API también manda los TAGs que cubre la casa: no se repiten; los demás del ticket sí se dicen.
    const nuevo = { ...tag, numero: '10000777', efecto: 'se_cancela' as const, suspendidoDesde: null }
    expect(textosDeRegreso({ regresos: [tag, nuevo], regresoCasa: { ...casa, suspendidoDesde: '2026-10' } })).toEqual(['La casa UNO-A-102 vuelve a quedar suspendida desde oct 2026 y sus TAGs con ella.', '10000777 se cancelará'])
  })
})
