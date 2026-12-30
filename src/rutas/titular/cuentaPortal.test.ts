import { describe, expect, it } from 'vitest'
import { avisoDelPortal, preguntaPorLaCuenta } from './cuentaPortal'

const ACTIVO = { tipo: 'residente', celular: '8187654321', portal: { activadoEn: '2026-12-04T01:21:00.000Z' } } as const

describe('SCRUM-84: cuándo se pregunta por la cuenta del portal', () => {
  it('solo a un residente que ya usa el portal y con un número completo y distinto', () => {
    expect(preguntaPorLaCuenta(ACTIVO, '5555550101', false)).toBe(true)
    expect(preguntaPorLaCuenta(ACTIVO, '555555', false)).toBe(false)
    expect(preguntaPorLaCuenta(ACTIVO, '81 8765 4321', false)).toBe(false)
    expect(preguntaPorLaCuenta({ ...ACTIVO, portal: { activadoEn: null } }, '5555550101', false)).toBe(false)
    expect(preguntaPorLaCuenta({ ...ACTIVO, portal: undefined }, '5555550101', false)).toBe(false)
    expect(preguntaPorLaCuenta({ ...ACTIVO, tipo: 'proveedor' }, '5555550101', false)).toBe(false)
  })
  it('si la API la exige se pregunta aunque la ficha, vieja, diga otra cosa', () => {
    expect(preguntaPorLaCuenta({ ...ACTIVO, portal: { activadoEn: null } }, '5555550101', true)).toBe(true)
    expect(preguntaPorLaCuenta(ACTIVO, '8187654321', true)).toBe(true)
  })
})

describe('SCRUM-84: qué se avisa después', () => {
  it('cada resultado tiene su mensaje; sin cambio de teléfono o con el portal apagado, ninguno', () => {
    const { portal } = ACTIVO
    const textos = (['movida', 'separada', 'ya_tenia', 'sin_cuenta', 'retirada'] as const).map((portalCambio) => avisoDelPortal({ portal, portalCambio }, 'retirar'))
    expect(new Set(textos).size).toBe(5)
    expect(textos).not.toContain(null)
    expect(textos[2]).toBe('Teléfono guardado. Ese número ya tenía cuenta: entra con la contraseña de esa cuenta.')
    expect(avisoDelPortal({ portal }, null)).toBeNull()
    expect(avisoDelPortal({ portal: undefined, portalCambio: 'sin_cuenta' }, null)).toBeNull()
  })
  it('si se pidió conservar la cuenta y no se pudo, no dice que el número estaba mal', () => {
    const f = { portal: ACTIVO.portal, portalCambio: 'retirada' } as const
    expect(avisoDelPortal(f, 'conservar')).toBe('Teléfono guardado. La cuenta no se pudo pasar: para entrar al portal, crea su contraseña con el número nuevo.')
    expect(avisoDelPortal(f, 'retirar')).toContain('con el número correcto')
  })
})
