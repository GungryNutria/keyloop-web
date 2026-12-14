import { describe, expect, it } from 'vitest'
import { hace, textoDeRegreso, textoDeRegresoDeCasa } from './datos'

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
    expect(textoDeRegreso({ tagId: 'a', numero: '10000777', pagadoHasta: '2026-10', efecto: 'se_cancela', estadoAdminNuevo: 'cancelado' })).toBe('10000777 se cancelará')
    expect(textoDeRegreso({ tagId: 'b', numero: '10000002', pagadoHasta: '2026-09', efecto: 'vuelve_a_estado', estadoAdminNuevo: 'activo' })).toBe('10000002 vuelve a activo con pagado hasta sep 2026')
    expect(textoDeRegreso({ tagId: 'c', numero: '10000001', pagadoHasta: null, efecto: 'regresa_pagado', estadoAdminNuevo: null })).toBe('10000001 regresa a pagado hasta sin pago')
  })
})

describe('textoDeRegresoDeCasa (spec 008, R-6)', () => {
  it('la casa regresa con su cuota y sus TAGs con ella; sin cuota no dice nada', () => {
    expect(textoDeRegresoDeCasa([{ tipo: 'nuevo_tag' }, { tipo: 'cuota_unidad', unidadClave: 'UNO-A-102', pagadoHastaAnterior: '2026-11' }]))
      .toBe('La casa UNO-A-102 regresa a pagado hasta nov 2026 y sus TAGs con ella.')
    expect(textoDeRegresoDeCasa([{ tipo: 'cuota_unidad', unidadClave: 'ROB-B-204', pagadoHastaAnterior: null }])).toBe('La casa ROB-B-204 queda sin pagos y sus TAGs con ella.')
    expect(textoDeRegresoDeCasa([{ tipo: 'mensual' }])).toBeNull()
  })
})
